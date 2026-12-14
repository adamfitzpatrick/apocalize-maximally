import * as cdk from 'aws-cdk-lib';
import * as cloudtrail from 'aws-cdk-lib/aws-cloudtrail';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export class AuditStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const account = props?.env?.account;
    const region = props?.env?.region;
    if (!account || !region) {
      throw new Error('AuditStack requires env.account and env.region.');
    }

    const trailBucket = new s3.Bucket(this, 'CloudTrailBucket', {
      bucketName: `apocalize-cloudtrail-${account}-${region}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
      lifecycleRules: [
        {
          id: 'ExpireNoncurrentTrailObjects',
          noncurrentVersionExpiration: cdk.Duration.days(90)
        },
        {
          id: 'ExpireTrailObjects',
          expiration: cdk.Duration.days(2555)
        }
      ]
    });

    const trailLogGroup = new logs.LogGroup(this, 'CloudTrailLogGroup', {
      logGroupName: '/apocalize/cloudtrail',
      retention: logs.RetentionDays.ONE_YEAR,
      removalPolicy: cdk.RemovalPolicy.RETAIN
    });

    const trail = new cloudtrail.Trail(this, 'AccountTrail', {
      trailName: 'apocalize-cloudtrail',
      bucket: trailBucket,
      s3KeyPrefix: 'cloudtrail',
      includeGlobalServiceEvents: true,
      isMultiRegionTrail: true,
      enableFileValidation: true,
      sendToCloudWatchLogs: true,
      cloudWatchLogGroup: trailLogGroup,
      managementEvents: cloudtrail.ReadWriteType.ALL
    });

    new cdk.CfnOutput(this, 'TrailArn', {
      value: trail.trailArn
    });
    new cdk.CfnOutput(this, 'TrailBucketName', {
      value: trailBucket.bucketName
    });
    new cdk.CfnOutput(this, 'TrailLogGroupName', {
      value: trailLogGroup.logGroupName
    });
  }
}
