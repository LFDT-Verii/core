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

import { useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import PropTypes from 'prop-types';
import { useDelete, useNotify } from 'react-admin';
import { Link as RouterLink, useNavigate } from 'react-router';
import useSelectedOrganization from '@/state/selectedOrganizationState.js';
import { getHost } from '@/utils/index.jsx';
import { splitServicesByApproval } from '@/utils/organizationServices.js';
import Popup from '../common/Popup.jsx';

const DeleteOrganization = ({ organization, isDeleting, setIsDeleting, refetchOrganization }) => {
  const { id, profile } = organization;
  const { approved, notApproved } = splitServicesByApproval(organization);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [, setDid] = useSelectedOrganization();
  const navigate = useNavigate();
  const notify = useNotify();

  const [deleteOne] = useDelete(
    'organizations',
    { id, previousData: organization },
    {
      onSuccess: () => {
        setDid('');
        notify(`${profile.name} deleted`);
        navigate('/all-organizations', { replace: true });
      },
      onError: async () => {
        await refetchOrganization();
        setIsDialogOpen(false);
        setIsDeleting(false);
        notify(`Couldn’t delete ${profile.name}`, { type: 'error' });
      },
    },
  );

  const handleConfirm = () => {
    setIsDeleting(true);
    deleteOne();
  };

  return (
    <Stack component="section" aria-label="Delete organization" sx={sx.section}>
      <Box sx={{ flex: '1 1 340px' }}>
        <Typography variant="h5" component="h2" mb={0.75}>
          Delete organization
        </Typography>
        <Typography>{getStatus(approved.length, notApproved.length)}</Typography>
      </Box>
      <Stack direction="row" flexWrap="wrap" gap={1.5}>
        {approved.length > 0 && (
          <Button variant="outlined" color="secondary" component={RouterLink} to="/services">
            Go to services
          </Button>
        )}
        <Button
          variant="contained"
          disableElevation
          disabled={approved.length > 0}
          sx={sx.deleteButton}
          onClick={() => setIsDialogOpen(true)}
        >
          Delete organization
        </Button>
      </Stack>
      {isDialogOpen && (
        <DeleteDialog
          organization={organization}
          serviceCount={notApproved.length}
          isDeleting={isDeleting}
          onClose={() => setIsDialogOpen(false)}
          onConfirm={handleConfirm}
        />
      )}
    </Stack>
  );
};

const getStatus = (approvedCount, notApprovedCount) => {
  if (approvedCount > 0) {
    return approvedCount === 1
      ? '1 service is still approved. Disapprove it first.'
      : `${approvedCount} services are still approved. Disapprove them first.`;
  }
  if (notApprovedCount === 0) {
    return 'It has no services, so you can delete it.';
  }
  return notApprovedCount === 1
    ? 'Its service isn’t approved, so you can delete it.'
    : `None of its ${notApprovedCount} services is approved, so you can delete it.`;
};

const DeleteDialog = ({ organization, serviceCount, isDeleting, onClose, onConfirm }) => (
  <Popup
    title={`Delete ${organization.profile.name}?`}
    onClose={isDeleting ? () => {} : onClose}
    disableCloseButton={isDeleting}
    isOpen
  >
    <Stack gap={2.5}>
      <Typography variant="pm" component="p" sx={sx.identity}>
        <strong>{getHost(organization.profile.website)}</strong>
        <br />
        {organization.id}
      </Typography>
      <Typography>
        {`${getLosses(serviceCount)} from the registrar. Its DID stops resolving, so credentials it already issued may no longer verify.`}
      </Typography>
      <Typography>You can’t restore it from here, and nobody is emailed.</Typography>
    </Stack>
    <Stack sx={sx.buttons}>
      <Button variant="outlined" color="secondary" disabled={isDeleting} onClick={onClose}>
        Cancel
      </Button>
      <Button
        variant="contained"
        disableElevation
        loading={isDeleting}
        loadingPosition="start"
        sx={sx.deleteButton}
        onClick={onConfirm}
      >
        Delete organization
      </Button>
    </Stack>
  </Popup>
);

const getLosses = (serviceCount) => {
  if (serviceCount === 0) {
    return 'Its profile disappears';
  }
  return `Its profile and ${serviceCount} unapproved ${serviceCount === 1 ? 'service' : 'services'} disappear`;
};

const sx = {
  section: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 4,
    rowGap: 2,
    mt: 3.5,
    px: 4,
    py: 3.5,
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: 1,
  },
  // The theme's disabled style is white on light grey, which hides the spinner.
  deleteButton: {
    '&.Mui-disabled': { bgcolor: 'primary.main', opacity: 0.45 },
  },
  identity: {
    px: 2,
    py: 1.75,
    borderRadius: 1,
    bgcolor: 'background.light',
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
DeleteOrganization.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  organization: PropTypes.object.isRequired,
  isDeleting: PropTypes.bool.isRequired,
  setIsDeleting: PropTypes.func.isRequired,
  refetchOrganization: PropTypes.func.isRequired,
};

// eslint-disable-next-line better-mutation/no-mutation
DeleteDialog.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  organization: PropTypes.object.isRequired,
  serviceCount: PropTypes.number.isRequired,
  isDeleting: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
};

export default DeleteOrganization;
