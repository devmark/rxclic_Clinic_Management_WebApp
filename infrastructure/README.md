# Manual EC2 provisioning

The [workflow](../.github/workflows/provision.yml) runs only on GitHub Actions dispatch. No push or pull request creates AWS resources. Merge it into main to expose the Run workflow button. Either main or infrastructure-and-ci can run it. Protect both branches because workflows on those branches can assume the deployment role.

## One-time AWS connection

1. Open AWS CloudFormation in **us-east-1**. Create a stack using [bootstrap.yaml](bootstrap.yaml). Name it rxclic-ci. Choose CreateProvider **no** if IAM already lists token.actions.githubusercontent.com, otherwise yes. The existing provider must include the audience sts.amazonaws.com. Review the IAM permissions and acknowledge CAPABILITY_IAM.
2. The stack creates an IAM role for GitHub OIDC and a private versioned state bucket. It does not launch EC2. Copy RoleArn and StateBucket from Outputs. The trust policy uses the immutable GitHub owner and repository IDs for this repo. If the organization customizes OIDC subjects, update the exact subject values before deploying.
3. Generate your SSH key once on your own PC, or reuse an existing Ed25519 public key. Never upload the private key. Run this in PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME/.ssh" | Out-Null
if (!(Test-Path "$HOME/.ssh/rxclic-ec2") -and !(Test-Path "$HOME/.ssh/rxclic-ec2.pub")) {
  ssh-keygen -t ed25519 -f "$HOME/.ssh/rxclic-ec2" -C rxclic
}
Get-Content "$HOME/.ssh/rxclic-ec2.pub"
(Invoke-RestMethod https://checkip.amazonaws.com).Trim() + '/32'
```

4. In [repository variables](https://github.com/devmark/rxclic_Clinic_Management_WebApp/settings/variables/actions) choose **New repository variable** for each row.

| Variable | Value |
|---|---|
| AWS_ROLE_ARN | RoleArn output |
| TF_STATE_BUCKET | StateBucket output, just the bucket name |
| SSH_PUBLIC_KEY | One line starting with ssh-ed25519 from the .pub file |
| SSH_CIDR | Your operator IPv4 address followed by /32 |

## Run

Open [Actions](https://github.com/devmark/rxclic_Clinic_Management_WebApp/actions/workflows/provision.yml), select **Provision rxclic EC2**, then **Run workflow**. Choose the branch and run **plan** first. Review the logs. Run **apply** on the same commit when ready to incur charges. Apply builds a fresh plan and uses it in the same run. Terraform changes involving deletion or replacement are blocked. A newer Ubuntu AMI or changing keys can trigger this guard.

The job summary shows public IPv4, instance ID, security group ID, key name and SSH command. Use your local private key. No SSH connection from the runner is needed. The Terraform private_key_path and ssh_command outputs refer to the machine running Terraform, so use the summary command from your workstation.

## Scope and state

This provisions one Ubuntu 24.04 t2.medium, a 12 GiB encrypted root volume, a key pair and a security group in the default VPC in us-east-1. Confirm the selected default subnet has an internet route and supports the instance type. Ports 80 and 443 are public. SSH allows only SSH_CIDR. Application deployment, DNS and TLS are separate.

All runs share rxclic/ec2/terraform.tfstate with native S3 locking. Keep the bucket and key stable. If you previously applied locally, migrate that state before any CI apply to prevent duplicates. The bucket is retained on stack deletion. No automatic teardown is included.

Local static checks from infrastructure/terraform use Terraform 1.10+:

```powershell
terraform fmt -check
terraform init -backend=false -lockfile=readonly
terraform validate
```

Reference: [GitHub manual dispatch](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow), [AWS OIDC](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws), [Terraform S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3).
