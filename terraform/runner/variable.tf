variable "aws_region" {
  default = "us-east-1"
}

variable "instance_type" {
  default = "t3.large"
}

variable "instance_name" {
  default = "rxclic-jenkins-runner"
}

variable "key_name" {
  description = "Existing AWS EC2 key pair name"
  type        = string
}

variable "my_ip" {
  description = "Your public IPv4 address with /32"
  type        = string

  validation {
    condition = (
      can(cidrnetmask(var.my_ip)) &&
      endswith(var.my_ip, "/32")
    )
    error_message = "Provide your IPv4 address with /32."
  }
}