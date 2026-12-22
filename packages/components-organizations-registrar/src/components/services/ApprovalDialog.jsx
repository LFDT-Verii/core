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

import { Box, Button, Stack, Typography } from '@mui/material';
import PropTypes from 'prop-types';
import {
  formatServiceCount,
  getServiceTitle,
  isCredentialAgent,
} from '@/utils/organizationServices.js';
import Popup from '../common/Popup.jsx';
import AgentWarnings from './AgentWarnings.jsx';

const ApprovalDialog = ({
  isApproving,
  services,
  organization,
  organizations,
  onClose,
  onConfirm,
}) => {
  const verb = isApproving ? 'Approve' : 'Disapprove';
  const isSingle = services.length === 1;
  const count = formatServiceCount(services.length);
  const isChecking = isCheckingAgentUse(isApproving, services, organizations);

  return (
    <Popup title={`${verb} ${isSingle ? 'this service' : count}?`} onClose={onClose} isOpen>
      <Stack gap={2.5}>
        <Box component="ul" sx={sx.services}>
          {services.map((service) => (
            <li key={service.id}>
              {getServiceTitle(service)}{' '}
              <Box component="span" sx={sx.serviceId}>
                {service.id}
              </Box>
            </li>
          ))}
        </Box>
        {!isApproving && (
          <AgentWarnings
            services={services}
            organization={organization}
            organizations={organizations}
            isChecking={isChecking}
          />
        )}
        {getConsequences(isApproving, isSingle).map((text) => (
          <Typography key={text}>{text}</Typography>
        ))}
      </Stack>
      <Stack sx={sx.buttons}>
        <Button variant="outlined" color="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={isApproving ? 'secondary' : 'primary'}
          disableElevation
          disabled={isChecking}
          onClick={onConfirm}
        >
          {isSingle ? verb : `${verb} ${count}`}
        </Button>
      </Stack>
    </Popup>
  );
};

const isCheckingAgentUse = (isApproving, services, organizations) =>
  !isApproving && !organizations && services.some(isCredentialAgent);

const getConsequences = (isApproving, isSingle) => {
  if (isApproving) {
    return ['The organization’s admins get an email when you approve.'];
  }
  return isSingle
    ? [
        'It leaves the Network Registry and loses its network permissions.',
        'Nobody is emailed, so tell the organization yourself. You can approve it again later.',
      ]
    : [
        'Disapproved services leave the Network Registry and lose their network permissions.',
        'Nobody is emailed, so tell the organization yourself. You can approve again later.',
      ];
};

const sx = {
  services: {
    m: 0,
    pl: 2.75,
    fontWeight: 600,
  },
  serviceId: {
    fontWeight: 400,
    overflowWrap: 'anywhere',
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 2,
    mt: 4,
  },
};

// eslint-disable-next-line better-mutation/no-mutation
ApprovalDialog.propTypes = {
  isApproving: PropTypes.bool.isRequired,
  // eslint-disable-next-line react/forbid-prop-types
  services: PropTypes.array.isRequired,
  // eslint-disable-next-line react/forbid-prop-types
  organization: PropTypes.object.isRequired,
  // eslint-disable-next-line react/forbid-prop-types
  organizations: PropTypes.array,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};

export default ApprovalDialog;
