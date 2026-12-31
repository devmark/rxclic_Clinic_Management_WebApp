terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"
}

resource "aws_instance" "runner" {
  ami           = data.aws_ssm_parameter.ubuntu.value
  instance_type = var.instance_type

  key_name = var.key_name

  associate_public_ip_address = true

  vpc_security_group_ids = [
    aws_security_group.runner_sg.id
  ]

  root_block_device {
    volume_size = 40
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_tokens = "required"
  }

  user_data = file("${path.module}/userdata.sh")

  tags = {
    Name = var.instance_name
  }
}

resource "aws_eip" "runner_ip" {
  domain   = "vpc"
  instance = aws_instance.runner.id

  tags = {
    Name = "rxclic-runner-eip"
  }
}