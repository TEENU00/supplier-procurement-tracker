const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

let client = null;
function getClient() {
  if (!client) client = new S3Client({ region: process.env.AWS_REGION });
  return client;
}

/**
 * Uploads an invoice buffer to S3 under invoices/<orderId>/<filename>.
 * @returns {Promise<{ key: string, url: string }>}
 */
async function uploadInvoice({ orderId, filename, buffer, contentType }) {
  const bucket = process.env.S3_INVOICE_BUCKET;
  if (!bucket) {
    const err = new Error('S3_INVOICE_BUCKET is not configured on this server');
    err.status = 500;
    throw err;
  }

  const key = `invoices/${orderId}/${Date.now()}-${filename.replace(/[^\w.\-]/g, '_')}`;

  await getClient().send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: buffer, ContentType: contentType })
  );

  const url = `https://${bucket}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
  return { key, url };
}

async function deleteInvoice(key) {
  const bucket = process.env.S3_INVOICE_BUCKET;
  if (!bucket || !key) return;
  await getClient().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

module.exports = { uploadInvoice, deleteInvoice };
