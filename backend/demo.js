// demo.js  (npm run demo)
// The whole site with sample data, on the in-memory stand-in: no MySQL and no
// .env needed. Everything is forgotten when it stops.
const crypto = require('crypto');
const { installStandIn } = require('./standin/db');
const { fillSampleData, SAMPLE } = require('./standin/sample');

process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

async function demo() {
  await fillSampleData(installStandIn());
  require('./index').listen();
  console.log('Demo with sample data in memory. Log in with:');
  console.log(`  admin@example.com    ${SAMPLE.adminPassword}`);
  console.log(`  free@example.com     ${SAMPLE.consumerPassword}`);
  console.log(`  premium@example.com  ${SAMPLE.consumerPassword}`);
}

demo().catch((err) => {
  console.error(err);
  process.exit(1);
});
