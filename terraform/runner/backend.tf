terraform {
  backend "s3" {
    bucket       = "rxclic-terraform-state-devmark"
    key          = "runner/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}