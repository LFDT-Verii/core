/**
 * Copyright 2026 Velocity Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { Typography } from '@mui/material';
import PropTypes from 'prop-types';
import { isCredentialAgent, splitServicesByApproval } from '@/utils/organizationServices.js';

const AgentWarnings = ({ services, organization, organizations = [], isChecking }) => {
  // Services may reference an agent by any of its organization's DIDs.
  const dids = [organization.didDoc.id, ...(organization.didDoc.alsoKnownAs ?? [])];
  const agentUrls = services
    .filter(isCredentialAgent)
    .flatMap((agent) => dids.map((did) => `${did}${agent.id}`));
  const isUsingAgent = ({ serviceEndpoint }) => agentUrls.includes(serviceEndpoint);

  const dependentOrganizations = organizations.filter(
    (other) => other.id !== organization.id && other.services?.some(isUsingAgent),
  );
  const hasOwnDependents = splitServicesByApproval(organization).approved.some(
    (service) => isUsingAgent(service) && !services.some(({ id }) => id === service.id),
  );

  return (
    <>
      {isChecking && (
        <Typography role="status">Checking whether other organizations use this agent.</Typography>
      )}
      {dependentOrganizations.length > 0 && (
        <Typography sx={sx.warning}>
          {getOrganizationsWarning(dependentOrganizations.length)}
        </Typography>
      )}
      {hasOwnDependents && (
        <Typography sx={sx.warning}>
          This organization’s other services use this agent and may stop working.
        </Typography>
      )}
    </>
  );
};

const getOrganizationsWarning = (count) =>
  count === 1
    ? '1 other organization uses this agent. Its services may stop working.'
    : `${count} other organizations use this agent. Their services may stop working.`;

const sx = {
  warning: {
    px: 2,
    py: 1.75,
    borderRadius: 1,
    bgcolor: 'primary.light',
    color: 'primary.dark',
    fontWeight: 600,
  },
};

// eslint-disable-next-line better-mutation/no-mutation
AgentWarnings.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  services: PropTypes.array.isRequired,
  // eslint-disable-next-line react/forbid-prop-types
  organization: PropTypes.object.isRequired,
  // eslint-disable-next-line react/forbid-prop-types
  organizations: PropTypes.array,
  isChecking: PropTypes.bool.isRequired,
};

export default AgentWarnings;
