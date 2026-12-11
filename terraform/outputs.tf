output "ci_server_ip" {
  description = "Public IP of the Jenkins/SonarQube server"
  value       = aws_eip.ci.public_ip
}

output "ci_private_ip" {
  description = "Private IP of the CI server — used for the SonarQube -> Jenkins webhook"
  value       = aws_instance.ci.private_ip
}

output "app_server_ip" {
  description = "Public IP of the k3s app server"
  value       = aws_eip.app.public_ip
}

output "urls" {
  description = "Everything you need for the demo"
  value = {
    quizbattle = "http://${aws_eip.app.public_ip}"
    jenkins    = "http://${aws_eip.ci.public_ip}:8080"
    sonarqube  = "http://${aws_eip.ci.public_ip}:9000"
    grafana    = "http://${aws_eip.app.public_ip}:30300"
    prometheus = "http://${aws_eip.app.public_ip}:30900"
  }
}

output "ssh_commands" {
  value = {
    ci  = "ssh -i ${var.private_key_path} ubuntu@${aws_eip.ci.public_ip}"
    app = "ssh -i ${var.private_key_path} ubuntu@${aws_eip.app.public_ip}"
  }
}
