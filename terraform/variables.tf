variable "aws_region" {
  description = "AWS region (ap-south-1 = Mumbai, closest to Pakistan)"
  type        = string
  default     = "ap-south-1"
}

variable "instance_type" {
  description = "EC2 size. m7i-flex.large = 2 vCPU / 8 GB and is free-tier eligible on new accounts"
  type        = string
  default     = "m7i-flex.large"
}

variable "root_volume_gb" {
  description = "Disk size per server in GB"
  type        = number
  default     = 25
}

variable "public_key_path" {
  description = "Path to your SSH public key (create one with: ssh-keygen -t ed25519 -f ~/.ssh/quizbattle)"
  type        = string
  default     = "~/.ssh/quizbattle.pub"
}

variable "private_key_path" {
  description = "Matching private key — written into the Ansible inventory"
  type        = string
  default     = "~/.ssh/quizbattle"
}

variable "my_ip_cidr" {
  description = "Your IP for SSH, e.g. 39.45.10.20/32 (find it at https://checkip.amazonaws.com). 0.0.0.0/0 = anyone (less secure)."
  type        = string
  default     = "0.0.0.0/0"
}
