import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import * as dotenv from 'dotenv';
import { AuditStack } from '../lib/audit-stack';

dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') });

const account = process.env.AWS_ACCOUNT_ID;
const region = process.env.AWS_REGION;

if (!account || !region) {
  throw new Error(
    'Set AWS_ACCOUNT_ID and AWS_REGION in packages/backend/.env.'
  );
}

const app = new cdk.App();
new AuditStack(app, 'AuditStack', {
  env: { account, region },
  stackName: 'apocalize-audit',
  description:
    'Account CloudTrail audit trail for CloudFormation and other AWS API activity.'
});
