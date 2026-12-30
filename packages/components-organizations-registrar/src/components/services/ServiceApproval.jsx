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
import CheckIcon from '@mui/icons-material/Check';
import PropTypes from 'prop-types';
import Loading from '../Loading.jsx';

const ServiceApproval = ({ service, progress, error, isBusy, onApprove, onDisapprove }) => (
  <Stack sx={sx.bar}>
    <Typography
      variant="pm"
      component="p"
      role="status"
      sx={[{ flex: '1 1 300px' }, Boolean(error) && sx.error]}
    >
      {progress || error || getNote(service)}
    </Typography>
    {progress ? (
      <Box>
        <Loading size={18} />
      </Box>
    ) : (
      <ApprovalButton
        isApproved={service.activated}
        isDisabled={isBusy}
        onApprove={onApprove}
        onDisapprove={onDisapprove}
      />
    )}
  </Stack>
);

const getNote = ({ activated, serviceEndpoint }) => {
  if (activated) {
    return 'In the Network Registry.';
  }
  const isUsingAgent = serviceEndpoint.startsWith('did:');
  return `Not in the Network Registry. Approving emails the organization’s admins${
    isUsingAgent ? ' and its credential agent’s operator' : ''
  }.`;
};

const ApprovalButton = ({ isApproved, isDisabled, onApprove, onDisapprove }) =>
  isApproved ? (
    <Button variant="outlined" color="secondary" disabled={isDisabled} onClick={onDisapprove}>
      Disapprove
    </Button>
  ) : (
    <Button
      variant="contained"
      color="secondary"
      disableElevation
      startIcon={<CheckIcon />}
      disabled={isDisabled}
      onClick={onApprove}
    >
      Approve
    </Button>
  );

const sx = {
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    minHeight: 72,
    px: 4,
    py: 1.75,
    bgcolor: 'background.light',
    borderTop: '1px solid',
    borderColor: 'divider',
  },
  error: {
    color: 'primary.dark',
    fontWeight: 600,
  },
};

// eslint-disable-next-line better-mutation/no-mutation
ServiceApproval.propTypes = {
  service: PropTypes.shape({
    activated: PropTypes.bool.isRequired,
    serviceEndpoint: PropTypes.string.isRequired,
  }).isRequired,
  progress: PropTypes.string,
  error: PropTypes.string,
  isBusy: PropTypes.bool.isRequired,
  onApprove: PropTypes.func.isRequired,
  onDisapprove: PropTypes.func.isRequired,
};

// eslint-disable-next-line better-mutation/no-mutation
ApprovalButton.propTypes = {
  isApproved: PropTypes.bool.isRequired,
  isDisabled: PropTypes.bool.isRequired,
  onApprove: PropTypes.func.isRequired,
  onDisapprove: PropTypes.func.isRequired,
};

export default ServiceApproval;
