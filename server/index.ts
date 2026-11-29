// This is where the server code will go! You will have to learn about the AWS SDK modules.

// The core logic loop of the server: 
// while the server is up, continuously check the build queue (checking maybe once every 30 seconds or so.)
// if there is a build in queue, 
// take it out, read the database and the s3 bucket for the files and metadata.
// run the build action, then send the outputs to the output s3 bucket.

setTimeout(() => {
    console.log("Oooou shee the server do b running 👀")
}, 30000)