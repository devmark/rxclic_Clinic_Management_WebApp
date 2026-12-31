variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "bucket_name" {
  description = "S3 bucket for Terraform remote state"
  type        = string
  default     = "rxclic-terraform-state-devmark"
}