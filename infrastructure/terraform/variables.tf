variable "region" {
  type    = string
  default = "us-east-1"
}

variable "ssh_cidr" {
  type        = string
  description = "Operator IPv4 address with /32 suffix"
  validation {
    condition     = can(cidrnetmask(var.ssh_cidr)) && endswith(var.ssh_cidr, "/32")
    error_message = "Provide one IPv4 address with a /32 prefix."
  }
}

variable "key_path" {
  type        = string
  default     = "~/.ssh/rxclic-ec2"
  description = "SSH identity path. Only its .pub file is read."
}
