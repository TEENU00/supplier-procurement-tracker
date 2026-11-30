# Deploying to AWS (EC2 free tier + S3 + CloudWatch)

This deploys the API to a single `t3.micro`/`t2.micro` EC2 instance (free tier
eligible for 12 months), with invoice files in S3 and application logs in
CloudWatch Logs. Total setup time: ~30 minutes.

## 1. Database

The free tier doesn't include a managed MongoDB service, so pick one:

- **Recommended: MongoDB Atlas free tier (M0).** Create a cluster at
  mongodb.com/atlas, add the EC2 instance's IP (or `0.0.0.0/0` for a quick
  demo) to the Atlas IP access list, and copy the `mongodb+srv://...`
  connection string into `MONGO_URI`.
- **Self-hosted on the same instance.** Install MongoDB Community Edition
  on the EC2 box and point `MONGO_URI` at `mongodb://127.0.0.1:27017/procurement_tracker`.
  Simpler to set up, but you own backups/upgrades and it competes with the
  API for the instance's 1 GB of RAM.

## 2. S3 bucket for invoices

```bash
aws s3api create-bucket --bucket your-procurement-invoices --region us-east-1
aws s3api put-public-access-block --bucket your-procurement-invoices \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
```

Keep it private — the app uploads via the AWS SDK using the instance's IAM
role, never public URLs. (`PurchaseOrder.invoiceUrl` is a plain S3 URL for
this project's scope; if you need the uploaded file to be downloadable
directly from that URL, generate a pre-signed GET URL on read instead of
making the bucket public.)

## 3. IAM role for the EC2 instance

Create a role (`procurement-tracker-ec2-role`) with this inline policy, then
attach it to the instance at launch (Instance settings → IAM instance
profile). No access keys are stored on the box.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"],
      "Resource": "arn:aws:s3:::your-procurement-invoices/*"
    },
    {
      "Effect": "Allow",
      "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"],
      "Resource": "arn:aws:logs:*:*:*"
    }
  ]
}
```

## 4. Launch the EC2 instance

- AMI: Ubuntu Server 24.04 LTS, type `t3.micro` (or `t2.micro`).
- Attach the IAM role from step 3.
- Security group: allow inbound 22 (SSH, your IP only), 80 and 443 (HTTP/HTTPS, anywhere). Do **not** open 5000 publicly — nginx proxies to it.

## 5. First-time server setup

SSH in, then:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx
git clone <your-fork-url> procurement-tracker
cd procurement-tracker
npm ci --omit=dev
cp .env.example .env
# edit .env: MONGO_URI, JWT_SECRET (long random value), AWS_REGION,
# S3_INVOICE_BUCKET, CLOUDWATCH_LOG_GROUP=/procurement-tracker/app
```

Generate a strong `JWT_SECRET` with `openssl rand -hex 32`.

Install the systemd unit and nginx site, then start everything:

```bash
sudo cp deploy/procurement-tracker.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now procurement-tracker

sudo cp deploy/nginx.conf /etc/nginx/sites-available/procurement-tracker
sudo ln -s /etc/nginx/sites-available/procurement-tracker /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Verify:

```bash
curl http://<instance-public-ip>/health
# {"ok":true}
```

For HTTPS on a real domain, point a DNS A record at the instance and run
`sudo apt-get install -y certbot python3-certbot-nginx && sudo certbot --nginx`.

## 6. CloudWatch Logs

With `CLOUDWATCH_LOG_GROUP` set, the app (via `winston-cloudwatch`) creates
the log group/stream on first boot and ships every log line there — no
CloudWatch Agent needed. View logs:

```bash
aws logs tail /procurement-tracker/app --follow
```

## 7. Redeploying updates

`deploy.sh` pulls the latest code, reinstalls dependencies, and restarts the
service:

```bash
./deploy/deploy.sh
```

## Free-tier notes

- EC2 `t2.micro`/`t3.micro`: 750 instance-hours/month free for 12 months.
- S3: 5 GB standard storage free for 12 months — plenty for invoice PDFs.
- CloudWatch Logs: 5 GB ingestion + 5 GB storage free per month (always-free tier).
- MongoDB Atlas M0: free forever, 512 MB storage.
