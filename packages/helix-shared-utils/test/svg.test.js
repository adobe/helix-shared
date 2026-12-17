/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import assert from 'assert';
import { SVG_ERROR_CODES, SVGValidationError, validateSVG } from '../src/utils.js';

const scripting = (path) => ({
  name: 'SVGValidationError',
  message: `Script or event handler detected in SVG at: ${path}`,
  code: SVG_ERROR_CODES.SCRIPTING_DETECTED,
  path,
});

describe('validateSVG Tests', () => {
  for (const [title, svg, path] of [
    ['a script tag', `<?xml version="1.0" encoding="utf-8"?>
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 54">
  <circle cx="40" cy="40" r="24">
    <script>alert('I can do evil things...');</script>
  </circle>
</svg>`, '/svg/circle[0]'],
    ['an onload handler', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="100" height="100"/></svg>', '/svg'],
    ['an uppercase event handler', '<svg xmlns="http://www.w3.org/2000/svg"><rect ONCLICK="alert(1)"/></svg>', '/svg/rect[0]'],
    ['a javascript: href', '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:console.log(1)"><text>x</text></a></svg>', '/svg/a[0]'],
    ['an obfuscated javascript: xlink:href', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><a xlink:href=" JavA&#x09;Script:alert(1)"><text>x</text></a></svg>', '/svg/a[0]'],
    ['a javascript: href set via animate', '<svg xmlns="http://www.w3.org/2000/svg"><a><animate attributeName="href" values="javascript:alert(1)"/><text>x</text></a></svg>', '/svg/a[0]/animate[0]'],
    ['an iframe srcdoc inside a foreignObject', `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">
  <foreignObject width="100" height="100">
    <iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="&lt;script&gt;alert(document.domain)&lt;/script&gt;"/>
  </foreignObject>
</svg>`, '/svg/foreignobject[0]'],
    ['a namespace prefixed script', `<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg">
  <s:script>alert(1)</s:script>
</svg>`, '/svg'],
    ['a namespace prefixed foreignObject', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="x"/></s:foreignObject></svg>', '/svg/s:foreignobject[0]'],
    ['a prefixed XHTML namespace', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"/></svg>', '/svg'],
    ['an obfuscated XHTML namespace', '<svg xmlns="http://www.w3.org/2000/svg"><g><iframe xmlns=" http://www.w3.org/1999/XHTML " srcdoc="x"/></g></svg>', '/svg/g[0]/iframe[0]'],
    ['an XHTML namespace from an entity', '<!DOCTYPE svg [<!ENTITY ns "http://www.w3.org/1999/xhtml">]><svg xmlns="http://www.w3.org/2000/svg" xmlns:h="&ns;"><h:embed src="x"/></svg>', '/svg'],
  ]) {
    it(`rejects an SVG with ${title}`, async () => {
      await assert.rejects(validateSVG(svg), scripting(path));
    });
  }

  for (const [entity, path] of [
    ['<!ENTITY x "<script>alert(1)</script>">', '<!ENTITY x "<script>'],
    ['<!ENTITY x "&#60;script>alert(1)&#60;/script>">', '<!ENTITY x "&#60;script>'],
    ['<!ENTITY a "&b;">', '<!ENTITY a "&b;">'],
    ['<!ENTITY % p "<!ENTITY x \'y\'>"> %p;', '<!ENTITY % p "<!ENTITY x \'y\'>'],
    ['<!ENTITY x SYSTEM "https://evil.example.com/x.xml">', '<!ENTITY x SYSTEM "https://evil.example.com/x.xml">'],
    ['<!ATTLIST svg onload CDATA "alert(1)">', '<!ATTLIST svg onload CDATA "alert(1)">'],
    ['<!entity x "y">', '<!entity x "y">'],
  ]) {
    it(`rejects an unsafe declaration: ${entity}`, async () => {
      const svg = `<?xml version="1.0"?><!DOCTYPE svg [${entity}]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>`;
      await assert.rejects(validateSVG(svg), scripting(path));
    });
  }

  it('rejects an SVG that is not parsable', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><!-- foo -></svg>';
    await assert.rejects(validateSVG(svg), (e) => {
      assert.ok(e instanceof SVGValidationError);
      assert.strictEqual(e.message, 'Unable to parse SVG XML');
      assert.strictEqual(e.code, SVG_ERROR_CODES.PARSING_FAILED);
      assert.ok(e.cause instanceof Error);
      return true;
    });
  });

  for (const [title, svg] of [
    ['a non svg root', '<xml xmlns="http://www.w3.org/2000/svg"><rect/></xml>'],
    ['a script root', '<script>alert(1)</script>'],
    ['empty content', ''],
  ]) {
    it(`rejects ${title}`, async () => {
      await assert.rejects(validateSVG(svg), {
        message: 'Expected XML content with an SVG root item',
        code: SVG_ERROR_CODES.ROOT_ITEM_MISSING,
      });
    });
  }

  it('accepts safe entity declarations', async () => {
    await validateSVG(Buffer.from(`<?xml version="1.0"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [
  <!ENTITY ns_extend "http://ns.adobe.com/Extensibility/1.0/">
  <!ENTITY ns_ai 'http://ns.adobe.com/AdobeIllustrator/10.0/'>
]>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="&ns_extend;" xmlns:i="&ns_ai;"></svg>`));
  });

  it('accepts undeclared entity references', async () => {
    await validateSVG(`<svg version="1.1" xmlns:x="&ns_extend;" xmlns:i="&ns_ai;"
  xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 234"><g/></svg>`);
  });

  it('accepts an SVG with a regular href', async () => {
    await validateSVG('<svg xmlns="http://www.w3.org/2000/svg"><a href="https://www.adobe.com/"><text>x</text></a></svg>');
  });
});
