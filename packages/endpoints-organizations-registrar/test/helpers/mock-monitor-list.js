const nock = require('./nock');

const mockMonitorList = (data, requestCount = 1) =>
  nock('https://betteruptime.com')
    .get('/api/v2/monitors')
    .times(requestCount)
    .reply(200, { data });

module.exports = { mockMonitorList };
