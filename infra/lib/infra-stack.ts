import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as cdk from "aws-cdk-lib/core";
import * as autoscaling from "aws-cdk-lib/aws-autoscaling";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { Construct } from "constructs";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { DockerImageAsset } from "aws-cdk-lib/aws-ecr-assets";
import config from "../config";
import * as s3n from "aws-cdk-lib/aws-s3-notifications";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb"

export class InfraStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const vpc: ec2.Vpc = new ec2.Vpc(this, "VPC");

    /////////////////////////////////
    //   Queue for build events    //
    /////////////////////////////////

    const unityBuildQueue = new sqs.Queue(this, "UnityBuildQueue", {
      visibilityTimeout: cdk.Duration.seconds(120),
    });

    //////////////////////////////////
    // Server for the unity builds  //
    //////////////////////////////////

    const serverCodeImage = new DockerImageAsset(this, "UnityBuildServerDockerImage", {
      directory: config.pathToServerDirectory,
    });

    const buildServerRole = new iam.Role(this, "BuildServerRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
      description: "Allows instances to access ECR",
    });

    const buildUnitySsmParameterArn = (parameterName: string) => `arn:aws:ssm:${cdk.Aws.REGION}:${cdk.Aws.ACCOUNT_ID}:parameter/unity-build/${parameterName}`;

    const unityUsernameArn = buildUnitySsmParameterArn("unity-username");
    const unityPasswordArn = buildUnitySsmParameterArn("unity-password");
    const unitySerialArn = buildUnitySsmParameterArn("unity-serial");

    const unityUsernameParameter = ssm.StringParameter.fromStringParameterArn(this, "UnityUsernameParameter", unityUsernameArn);
    const unityPasswordParameter = ssm.StringParameter.fromStringParameterArn(this, "UnityPasswordParameter", unityPasswordArn);
    const unitySerialParameter = ssm.StringParameter.fromStringParameterArn(this, "UnitySerialParameter", unitySerialArn);

    serverCodeImage.repository.grantPull(buildServerRole);

    const userData = ec2.UserData.forLinux();
    const registryUrl = `${cdk.Aws.ACCOUNT_ID}.dkr.ecr.${cdk.Aws.REGION}.amazonaws.com`;

    userData.addCommands(
      "sudo dnf update -y",
      "sudo dnf install -y docker",
      "sudo systemctl enable --now docker",
      "sudo usermod -aG docker ec2-user",
      `aws ecr get-login-password --region ${cdk.Aws.REGION} | docker login --username AWS --password-stdin ${registryUrl}`,
      `docker pull ${serverCodeImage.imageUri}`,
      `docker run -d -p 80:80 ${serverCodeImage.imageUri}`,
    );

    const launchTemplate = new ec2.LaunchTemplate(this, "ServerSpotInstanceTemplate", {
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.C7I, ec2.InstanceSize.XLARGE),
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      userData,
    });

    unityUsernameParameter.grantRead(launchTemplate);
    unityPasswordParameter.grantRead(launchTemplate);
    unitySerialParameter.grantRead(launchTemplate);

    unityBuildQueue.grantConsumeMessages(launchTemplate);

    const asg = new autoscaling.AutoScalingGroup(this, "ServerSpotInstanceASG", {
      vpc,
      minCapacity: 0,
      maxCapacity: 1,
      mixedInstancesPolicy: {
        launchTemplate,
        instancesDistribution: {
          onDemandPercentageAboveBaseCapacity: 0,
          spotAllocationStrategy: autoscaling.SpotAllocationStrategy.CAPACITY_OPTIMIZED,
        },
      },
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
      },
    });

    const scalingMetric = new cloudwatch.Metric({
      namespace: "AWS/SQS",
      metricName: "ApproximateNumbersOfMessagesVisible",
      dimensionsMap: {
        QueueName: unityBuildQueue.queueName,
      },
    });

    asg.scaleOnMetric("ServerSpotInstanceQueueScaler", {
      metric: scalingMetric,
      scalingSteps: [
        { lower: 1, change: +1 },
        { upper: 0, change: -1 },
      ],
      adjustmentType: autoscaling.AdjustmentType.CHANGE_IN_CAPACITY,
    });

    //////////////////////////////////
    //            API job           //
    //////////////////////////////////

    // making da api lambda first b4 putting gateway in front

    const apiFunction = new NodejsFunction(this, "ApiHandlerFunction", {
      entry: config.pathToApiEntry,
      timeout: cdk.Duration.seconds(30),
    });

    const lambdaApiIntegration = new integrations.HttpLambdaIntegration("ApiLambdaIntegration", apiFunction);

    const tlsCertificate = acm.Certificate.fromCertificateArn(this, "CodeNinjasTlsCertificate", config.tlsCertificateArn);

    const api = new apigwv2.HttpApi(this, "HttpApi");

    api.addRoutes({
      path: config.apiRoute,
      methods: [apigwv2.HttpMethod.ANY],
      integration: lambdaApiIntegration,
    });

    new apigwv2.CfnApiMapping(this, "API Domain Mapping", {
      domainName: config.domain,
      apiId: api.apiId,
      stage: '$default',
      apiMappingKey: config.apiRoute
    })

    //////////////////////////////////
    //  s3/jobs for ingest/output   //
    //////////////////////////////////

    const ingestionBucket = new s3.Bucket(this, "UnityBuildsIngestionBucket");
    const outputBucket = new s3.Bucket(this, "UnityBuildsOutputBucket", {
      websiteIndexDocument: "index.html"
    });

    outputBucket.grantPublicAccess();

    const onFileIngestedLambda = new NodejsFunction(this, "FileIngestionJobFunction", {
      entry: config.pathToIngestionJobEntry
    })

    ingestionBucket.grantRead(onFileIngestedLambda)

    ingestionBucket.addEventNotification(s3.EventType.OBJECT_CREATED_POST, new s3n.LambdaDestination(onFileIngestedLambda))
  
    //////////////////////////////////
    //        Dynamodb table        //
    //////////////////////////////////

    // Access Pattern:
    // PK NINJA#<first.last>
    // SK BUILD#build_id
    // (check shared/models.ts for item data)
    
    const dbTable = new dynamodb.Table(this, "DatabaseTable", {
      partitionKey: {
        name: "pk1",
        type: dynamodb.AttributeType.STRING
      },
      sortKey: {
        name: "sk1",
        type: dynamodb.AttributeType.STRING
      }
    });

    dbTable.grantReadWriteData(onFileIngestedLambda)
    dbTable.grantReadWriteData(launchTemplate)


  }
}
