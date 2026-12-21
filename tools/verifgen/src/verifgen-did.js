const { program } = require('commander');
const common = require('./common');

const generateDidFiles = ({ persona }) => {
  try {
    const { privateKey, didObject } = common.generateDid();
    const privateKeyFileName = `${persona}.prv.key.json`;
    const didFileName = `${persona}.did`;

    common.writeFile(privateKeyFileName, common.stringifyJson(privateKey));
    common.writeFile(didFileName, JSON.stringify(didObject, null, 2));
  } catch (ex) {
    common.printError(ex);
  }
};

program
  .name('verifgen did')
  .description('Generates a did with a public key, and a separate private key')
  .usage('[options]')
  .option(
    '-p, --persona <name>',
    'Name of the persona that the did is being generated for',
    'self',
  )
  .action(() => generateDidFiles(program.opts()))
  .parse(process.argv);
