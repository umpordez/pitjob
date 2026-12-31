#!/usr/bin/env node

var NODE = [22, 12];

var have = process.versions.node.split('.').map(Number);
var isOld = (have[0] - NODE[0] || have[1] - NODE[1]) < 0;

function fail(why) {
    console.error(why);
    process.exit(1);
}

if (isOld) {
    fail(
        'pitjob needs Node.js ' + NODE.join('.') + ' or newer, and this is '
        + process.versions.node + '.\n'
        + 'Get the current one at https://nodejs.org, or with nvm: '
        + 'nvm install 22'
    );
}

import('../dist/cli.js').catch(fail);
