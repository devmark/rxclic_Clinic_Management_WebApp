output "instance_id" {
  value = aws_instance.runner.id
}

output "public_ip" {
  value = aws_eip.runner_ip.public_ip
}

output "jenkins_url" {
  value = "http://${aws_eip.runner_ip.public_ip}:8080"
}

output "sonarqube_url" {
  value = "http://${aws_eip.runner_ip.public_ip}:9000"
}

output "security_group_id" {
  value = aws_security_group.runner_sg.id
}

output "key_name" {
  value = var.key_name
}