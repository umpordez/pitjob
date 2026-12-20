#!/usr/bin/env node

// What `pitjob` and `npx pitjob` run first. It is written to be read by
// any Node, so that an old one gets a sentence and not a syntax error
// from somewhere inside the app. Keep it in step with `engines`.
var NODE = [22, 12];

var have = process.versions.node.split('.').map(Number);
if (have[0] < NODE[0] || (have[0] === NODE[0] && have[1] < NODE[1])) {
    console.error(
        'pitjob needs Node.js ' + NODE.join('.') + ' or newer, and this is '
        + process.versions.node + '.\n'
        + 'Get the current one at https://nodejs.org, or with nvm: '
        + 'nvm install 22'
    );
    process.exit(1);
}

import('../dist/cli.js').catch(function (err) {
    console.error(err);
    process.exit(1);
});
