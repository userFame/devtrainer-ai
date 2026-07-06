import * as prettier from 'prettier/standalone';
import babel from 'prettier/plugins/babel';
import estree from 'prettier/plugins/estree';

// lang: 'js' (default) or 'ts'. 'babel-ts' is provided by the babel plugin,
// so TypeScript formats without pulling in a separate parser bundle.
export async function formatCode(code, lang = 'js') {
  return prettier.format(code, {
    parser: lang === 'ts' ? 'babel-ts' : 'babel',
    plugins: [babel, estree],
    semi: true,
    singleQuote: false,
    tabWidth: 2,
    printWidth: 90,
  });
}
