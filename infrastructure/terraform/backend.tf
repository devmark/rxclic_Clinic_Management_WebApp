terraform {
  backend "s3" {
    key          = "rxclic/ec2/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
