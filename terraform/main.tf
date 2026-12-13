# Two EC2 servers in the default VPC:
#   ci-server  -> Jenkins, SonarQube, Trivy, Docker (builds + tests + scans)
#   app-server -> k3s Kubernetes running QuizBattle + Prometheus + Grafana

data "aws_vpc" "default" {
  default = true
}

# Latest Ubuntu 24.04 LTS image from Canonical
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

resource "aws_key_pair" "deployer" {
  key_name   = "quizbattle-key"
  public_key = file(pathexpand(var.public_key_path))
}

# ---------------- Security groups (firewalls) ----------------

resource "aws_security_group" "ci" {
  name        = "quizbattle-ci-sg"
  description = "Jenkins + SonarQube server"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "SSH"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }
  ingress {
    description = "Jenkins UI + GitHub webhooks"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "SonarQube UI"
    from_port   = 9000
    to_port     = 9000
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "SonarQube UI on port 80 (for networks that block 9000)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "quizbattle-ci-sg" }
}

resource "aws_security_group" "app" {
  name        = "quizbattle-app-sg"
  description = "k3s Kubernetes node running QuizBattle"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "SSH"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }
  ingress {
    description = "QuizBattle web app (Traefik ingress)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "Grafana"
    from_port   = 30300
    to_port     = 30300
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "Prometheus"
    from_port   = 30900
    to_port     = 30900
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description     = "Kubernetes API - only from the Jenkins server"
    from_port       = 6443
    to_port         = 6443
    protocol        = "tcp"
    security_groups = [aws_security_group.ci.id]
  }
  ingress {
    description = "Kubernetes API - from your laptop (kubectl)"
    from_port   = 6443
    to_port     = 6443
    protocol    = "tcp"
    cidr_blocks = [var.my_ip_cidr]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "quizbattle-app-sg" }
}

# ---------------- EC2 instances ----------------

resource "aws_instance" "ci" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.deployer.key_name
  vpc_security_group_ids = [aws_security_group.ci.id]

  root_block_device {
    volume_size           = var.root_volume_gb
    volume_type           = "gp3"
    delete_on_termination = true
    encrypted             = true
  }

  metadata_options {
    http_tokens = "required" # IMDSv2 only (security best practice)
  }

  # A newer Ubuntu image must not destroy and recreate a running server
  lifecycle {
    ignore_changes = [ami]
  }

  tags = { Name = "quizbattle-ci-server", Role = "ci" }
}

resource "aws_instance" "app" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.deployer.key_name
  vpc_security_group_ids = [aws_security_group.app.id]

  root_block_device {
    volume_size           = var.root_volume_gb
    volume_type           = "gp3"
    delete_on_termination = true
    encrypted             = true
  }

  metadata_options {
    http_tokens = "required"
  }

  # A newer Ubuntu image must not destroy and recreate a running server
  lifecycle {
    ignore_changes = [ami]
  }

  tags = { Name = "quizbattle-app-server", Role = "app" }
}

# Elastic IPs keep the same public IP after you Stop/Start the instances to save credits
resource "aws_eip" "ci" {
  instance = aws_instance.ci.id
  domain   = "vpc"
  tags     = { Name = "quizbattle-ci-eip" }
}

resource "aws_eip" "app" {
  instance = aws_instance.app.id
  domain   = "vpc"
  tags     = { Name = "quizbattle-app-eip" }
}

# ---------------- Hand-off to Ansible ----------------
# Terraform writes the Ansible inventory so the two tools are connected automatically.
resource "local_file" "ansible_inventory" {
  filename        = "${path.module}/../ansible/inventory.ini"
  file_permission = "0644"
  content = templatefile("${path.module}/inventory.tftpl", {
    ci_public_ip   = aws_eip.ci.public_ip
    app_public_ip  = aws_eip.app.public_ip
    app_private_ip = aws_instance.app.private_ip
    ssh_key        = pathexpand(var.private_key_path)
  })
}
