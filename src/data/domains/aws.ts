import type { KnowledgeNode } from "../../types/knowledge";

export const awsDomain: KnowledgeNode = {
  id: "aws",
  title: "AWS",
  subtitle: "Build in the cloud",
  icon: "cloud",
  description: "From your first bucket to a world of possibilities. Explore the building blocks of the cloud.",
  keyPoints: [
    "Choose a service around the problem you want to solve.",
    "Understand security, cost, and availability together.",
    "Start small: this learning map can live in an S3 bucket.",
  ],
  children: [
    {
      id: "s3",
      title: "S3",
      subtitle: "Simple Storage Service",
      icon: "box",
      description: "Amazon Simple Storage Service is object storage for files of almost any kind, from images and backups to the files of a static website.",
      keyPoints: [
        "Organise objects in buckets.",
        "Identify each object with a unique key inside its bucket.",
        "Control access with IAM and bucket policies.",
      ],
      questions: [
        {
          question: "Is S3 a file system?",
          answer: "S3 is object storage. Keys can contain slashes that resemble folders, but objects are accessed through service endpoints rather than a conventional mounted file system.",
        },
      ],
      children: [
        {
          id: "bucket",
          title: "Bucket",
          icon: "box",
          description: "A bucket is a container for objects in Amazon S3. Each bucket belongs to an AWS Region.",
          keyPoints: [
            "General purpose bucket names are unique across accounts and Regions within an AWS partition.",
            "Permissions and versioning can be configured at the bucket level.",
            "Keep private content separate from public website files.",
          ],
          questions: [
            {
              question: "Can a bucket contain folders?",
              answer: "The console displays folders, but S3 stores a flat collection of objects. A slash in an object key creates a familiar folder-like view.",
            },
          ],
          example: "my-learning-map/\n  index.html\n  assets/main.js\n  assets/character.webp",
          children: [
            {
              id: "s3-versioning",
              title: "Versioning",
              description: "Keep earlier versions of an object when it is overwritten or deleted.",
              keyPoints: [
                "Enable versioning before you need recovery.",
                "A delete marker can hide older versions without removing them.",
              ],
              questions: [
                {
                  question: "Does versioning replace backups?",
                  answer: "No. It helps recover object versions, but a separate backup or replication plan protects against broader failures and access mistakes.",
                },
              ],
              children: [
                {
                  id: "s3-delete-markers",
                  title: "Delete Markers",
                  description: "In a versioned bucket, a normal delete adds a marker that becomes the current version.",
                  keyPoints: [
                    "Older versions remain unless removed explicitly.",
                    "Remove the marker to make the prior version current again.",
                  ],
                },
              ],
            },
            {
              id: "s3-bucket-policy",
              title: "Bucket Policies",
              description: "Use a resource policy to grant or deny access to a bucket and its objects.",
              keyPoints: [
                "Keep Block Public Access enabled for private content.",
                "Scope permissions to the required principals and actions.",
              ],
              questions: [
                {
                  question: "How does a bucket policy differ from IAM?",
                  answer: "A bucket policy is attached to the S3 resource; an identity policy is attached to a user or role. AWS evaluates applicable policies together.",
                },
              ],
            },
          ],
        },
        {
          id: "object",
          title: "Object",
          icon: "file",
          description: "An object is a file plus its metadata. Its key identifies it within a bucket.",
          keyPoints: [
            "An object has data, a key, and metadata.",
            "Content-Type tells the browser how to handle a file.",
            "Versioning can preserve previous object versions.",
          ],
          questions: [
            {
              question: "What is an object key?",
              answer: "It is the complete name identifying an object in its bucket, such as assets/character.webp. The prefix assets/ is part of the key.",
            },
          ],
          example: "Key: assets/main.js\nContent-Type: application/javascript",
          children: [
            {
              id: "s3-object-metadata",
              title: "Metadata & Content Type",
              description: "Object metadata tells clients how to handle stored bytes and can carry application information.",
              keyPoints: [
                "Set Content-Type correctly for browser assets.",
                "Use metadata for small descriptive values, not for secrets.",
              ],
              questions: [
                {
                  question: "Why does Content-Type matter?",
                  answer: "It tells browsers whether bytes represent HTML, CSS, JavaScript, an image, or another format.",
                },
              ],
            },
            {
              id: "s3-storage-classes",
              title: "Storage Classes",
              description: "Choose a storage class based on access frequency, retrieval needs, and cost.",
              keyPoints: [
                "Less frequent access can reduce storage cost but may add retrieval cost or delay.",
                "Lifecycle rules can transition or expire objects.",
              ],
            },
          ],
        },
        {
          id: "static-website",
          title: "Static Website Hosting",
          icon: "globe",
          description: "Turn a collection of HTML, CSS, and JavaScript files into a website. S3 serves your files, and the browser brings them to life.",
          keyPoints: [
            "A static website does not require server-side scripts.",
            "Set index.html as the index document.",
            "Upload the contents of dist/, not the dist folder itself.",
            "S3 website endpoints use HTTP; use CloudFront for HTTPS.",
          ],
          questions: [
            {
              question: "What is a static website?",
              answer: "A static website consists mainly of HTML, CSS, images, and client-side JavaScript. It can be interactive, like this map, without running server-side scripts.",
            },
            {
              question: "How does Amazon S3 host a static website?",
              answer: "Enable static website hosting on a bucket, configure the index document (usually index.html), and make the intended website files readable. S3 provides a website endpoint that serves those files.",
            },
            {
              question: "Is an S3 website URL an API?",
              answer: "It is an HTTP endpoint primarily for serving files. An API usually exposes operations or structured data. For web APIs, endpoints have URLs, but not every URL is an API. S3 also has separate REST API endpoints for object operations.",
            },
          ],
          example: "npm run build\n\n# Upload the contents of dist/ to your bucket.\n# Index document: index.html",
          children: [
            {
              id: "static-deploy",
              title: "Build & Deploy",
              description: "Build the frontend and upload its output with the expected index file at the site root.",
              keyPoints: [
                "Run the production build before upload.",
                "Upload the contents of dist/, including nested assets.",
              ],
              questions: [
                {
                  question: "Why upload dist/ rather than src/?",
                  answer: "The browser needs the HTML and bundled assets produced by Vite, not the uncompiled TypeScript source.",
                },
              ],
            },
            {
              id: "static-https",
              title: "HTTPS Delivery",
              description: "Put CloudFront in front of S3 to provide an HTTPS URL and caching at the edge.",
              keyPoints: [
                "An S3 website endpoint serves HTTP.",
                "A private S3 origin with CloudFront origin access control keeps the bucket private.",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "ec2",
      title: "EC2",
      icon: "server",
      description: "Virtual servers in the cloud. Choose an instance, an operating system, and the capacity your application needs.",
      children: [
        {
          id: "ec2-instance-lifecycle",
          title: "Instance Lifecycle",
          description: "Launch, monitor, stop, and terminate virtual machines according to workload demand.",
          keyPoints: [
            "Choose an instance type for CPU, memory, and network needs.",
            "Stopping and terminating have different effects on attached resources and charges.",
          ],
          questions: [
            {
              question: "What is an AMI?",
              answer: "An Amazon Machine Image is a template for the operating system and software used when launching an instance.",
            },
          ],
        },
        {
          id: "ec2-networking",
          title: "Networking & Security",
          description: "Place instances in a VPC and limit their traffic with security groups.",
          keyPoints: [
            "Allow only required inbound ports and sources.",
            "Use IAM roles for application access to AWS services instead of embedded credentials.",
          ],
        },
      ],
    },
    {
      id: "lambda",
      title: "Lambda",
      icon: "zap",
      description: "Run functions in response to events without managing servers. Think triggers, short tasks, and automatic scaling.",
      children: [
        {
          id: "lambda-events",
          title: "Event Sources",
          description: "Invoke a function from an HTTP request, a schedule, a queue, or a service event.",
          keyPoints: [
            "Choose the invocation pattern for the source and failure mode.",
            "Make retried event processing safe for duplicates.",
          ],
          questions: [
            {
              question: "Why should event handlers be idempotent?",
              answer: "Some event sources retry or redeliver work, so processing the same event twice should not create an unintended second effect.",
            },
          ],
        },
        {
          id: "lambda-runtime",
          title: "Runtime & Concurrency",
          description: "Understand execution environments, timeouts, memory, and concurrent invocations.",
          keyPoints: [
            "Keep initialization outside the handler when it can be reused safely.",
            "Set timeouts and concurrency limits to protect downstream systems.",
          ],
        },
      ],
    },
    {
      id: "cloudfront",
      title: "CloudFront",
      icon: "globe",
      description: "A content delivery network that caches content near your users and can provide HTTPS for your website.",
      children: [
        {
          id: "cloudfront-cache",
          title: "Edge Caching",
          description: "Cache eligible responses near viewers to reduce origin requests and latency.",
          keyPoints: [
            "Use cache headers and policies deliberately.",
            "Version asset filenames so new deployments do not depend on broad invalidations.",
          ],
          questions: [
            {
              question: "Why might users still see an old file?",
              answer: "An edge cache or browser cache may serve a fresh cached copy until its lifetime expires or it is invalidated.",
            },
          ],
        },
        {
          id: "cloudfront-origin",
          title: "Origins & Access",
          description: "An origin supplies content to CloudFront when a requested response is not cached.",
          keyPoints: [
            "S3 and HTTP servers can be origins.",
            "Origin access control can restrict direct access to an S3 bucket origin.",
          ],
        },
      ],
    },
  ],
};
