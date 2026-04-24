const b = require('bcryptjs');

async function run() {
  const hash = await b.hash('admin123', 10);
  console.log('Hash:', hash);
  
  const match = await b.compare('admin123', hash);
  console.log('Match:', match);
}

run();