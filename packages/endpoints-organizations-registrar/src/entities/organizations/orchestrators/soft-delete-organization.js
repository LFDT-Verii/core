const { compact, filter, map } = require('lodash/fp');
const { removeMonitor } = require('../../monitors');
const {
  NodeServiceCategories,
} = require('../../organization-services/domains');

const initSoftDeleteOrganization =
  ({ removeAuth0Client }) =>
  async (organization, context) => {
    const { repos } = context;
    const did = organization.didDoc.id;
    const now = new Date();

    // hide the organization first: every organization finder excludes deleted
    // records, so a failure in the cleanup below leaves nothing visible
    const { authClients, services } = await repos.organizations.update(
      organization._id,
      { deletedAt: now },
      { authClients: 1, services: 1 },
    );

    await repos.groups
      .collection()
      .updateMany(
        { dids: did },
        { $pull: { dids: did }, $set: { updatedAt: now } },
      );

    // the group provisioned for the organization itself is keyed by its did;
    // once it holds no other dids and no client admins, remove it so a retried
    // registration can create it again instead of inserting a duplicate
    await repos.groups.collection().deleteMany({
      groupId: did,
      dids: { $size: 0 },
      $or: [
        { clientAdminIds: { $exists: false } },
        { clientAdminIds: { $size: 0 } },
      ],
    });

    const unremovedAuthClients = await Promise.all(
      map(
        (authClient) =>
          removeAuthClient({ did, authClient, removeAuth0Client }, context),
        authClients,
      ),
    );

    const nodeServices = filter(
      ({ type }) => NodeServiceCategories.includes(type),
      services,
    );
    // removeMonitor matches by substring, so parallel calls for "#cao-1" and
    // "#cao-10" would delete the same monitor twice
    for (const service of nodeServices) {
      // eslint-disable-next-line no-await-in-loop
      await removeServiceMonitor(did, service.id, context);
    }

    // repos.organizations.update can't find the organization once it is deleted
    await repos.organizations
      .collection()
      .updateOne(
        { _id: organization._id },
        { $set: { authClients: compact(unremovedAuthClients) } },
      );
  };

const removeAuthClient = async (
  { did, authClient, removeAuth0Client },
  context,
) => {
  const { log, sendError } = context;
  const { clientId, serviceId } = authClient;

  try {
    await removeAuth0Client(authClient);
    return undefined;
  } catch (error) {
    const message = 'Failed to remove organization Auth0 client';
    const messageContext = { did, clientId, serviceId };
    log.error({ err: error, ...messageContext }, message);
    sendError(error, { ...messageContext, message });
    return authClient;
  }
};

const removeServiceMonitor = async (did, serviceId, context) => {
  const { log, sendError } = context;
  try {
    await removeMonitor({ orgId: did, serviceId }, context);
  } catch (error) {
    const message = 'Failed to remove organization service monitor';
    const messageContext = { did, serviceId };
    log.error({ err: error, ...messageContext }, message);
    sendError(error, { ...messageContext, message });
  }
};

module.exports = { initSoftDeleteOrganization };
