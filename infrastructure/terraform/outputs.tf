output "public_ip" {
  value = aws_instance.web.public_ip
}
output "instance_id" {
  value = aws_instance.web.id
}
output "security_group_id" {
  value = aws_security_group.web.id
}
output "key_name" {
  value = aws_key_pair.deploy.key_name
}
output "public_key" {
  value = aws_key_pair.deploy.public_key
}
output "private_key_path" {
  value = pathexpand(var.key_path)
}
output "ssh_command" {
  value = "ssh -i \"${pathexpand(var.key_path)}\" ubuntu@${aws_instance.web.public_ip}"
}
