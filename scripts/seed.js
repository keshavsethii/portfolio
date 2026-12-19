const { readFiles, withDatabase } = require('../services/storage');
const Portfolio = require('../models/portfolio');

async function importPortfolio() {
  const data = await readFiles();
  console.log('Validated %d projects and case studies.', data.projects.length);
  if (process.argv.includes('--dry-run')) return;
  await withDatabase(async () => {
    const result = await Portfolio.updateOne(
      { _id: data._id },
      { $setOnInsert: data },
      { upsert: true },
    );
    console.log(result.upsertedCount ? 'Imported published portfolio.' : 'Existing portfolio left unchanged.');
  });
}

importPortfolio().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
