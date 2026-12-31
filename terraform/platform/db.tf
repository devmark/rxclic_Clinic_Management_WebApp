resource "aws_db_subnet_group" "postgres" {
  name       = "${var.project_name}-postgres"
  subnet_ids = aws_subnet.private[*].id

  tags = { Name = "${var.project_name}-postgres" }
}

resource "aws_security_group" "postgres" {
  name_prefix = "${var.project_name}-postgres-"
  description = "Private PostgreSQL access from EKS"
  vpc_id      = aws_vpc.main.id

  tags = { Name = "${var.project_name}-postgres" }
}

# Managed workers use the EKS-created cluster security group.
resource "aws_vpc_security_group_ingress_rule" "postgres_from_eks" {
  security_group_id            = aws_security_group.postgres.id
  referenced_security_group_id = aws_eks_cluster.main.vpc_config[0].cluster_security_group_id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
}

resource "aws_db_instance" "postgres" {
  identifier     = "${var.project_name}-postgres"
  engine         = "postgres"
  engine_version = "16"
  instance_class = "db.t4g.micro"

  db_name                     = "rxclic"
  username                    = "rxclicadmin"
  manage_master_user_password = true
  port                        = 5432

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_subnet_group_name   = aws_db_subnet_group.postgres.name
  vpc_security_group_ids = [aws_security_group.postgres.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period   = 7
  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${var.project_name}-postgres-final"

  tags = { Name = "${var.project_name}-postgres" }
}

output "db_host" {
  description = "PostgreSQL hostname for PGHOST, without the port."
  value       = aws_db_instance.postgres.address
}

output "db_port" {
  value = aws_db_instance.postgres.port
}

output "db_name" {
  value = aws_db_instance.postgres.db_name
}

output "db_master_secret_arn" {
  description = "Secrets Manager reference for database administration."
  value       = aws_db_instance.postgres.master_user_secret[0].secret_arn
}
