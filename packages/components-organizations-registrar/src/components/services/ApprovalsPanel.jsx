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

import { Box, Button, Link, Stack, Typography } from '@mui/material';
import PropTypes from 'prop-types';
import { useCreatePath } from 'react-admin';
import { Link as RouterLink } from 'react-router';
import { formatServiceCount, splitServicesByApproval } from '@/utils/organizationServices.js';

const ApprovalsPanel = ({ organization, isBusy, onApproveAll, onDisapproveAll }) => {
  const createPath = useCreatePath();
  const { approved, notApproved } = splitServicesByApproval(organization);

  return (
    <Stack component="section" aria-label="Approvals" sx={sx.panel}>
      <Box sx={{ flex: '1 1 260px' }}>
        <Typography variant="h5" component="h2">
          {`${approved.length} of ${formatServiceCount(approved.length + notApproved.length)} approved`}
        </Typography>
        <Typography variant="pm" component="p" sx={sx.hint}>
          Only superusers see these controls.
        </Typography>
        {approved.length === 0 && !isBusy && (
          <Typography variant="pm" component="p">
            <Link
              component={RouterLink}
              to={createPath({ resource: 'organizations', type: 'show', id: organization.id })}
            >
              Delete this organization
            </Link>{' '}
            from its profile.
          </Typography>
        )}
      </Box>
      <Stack direction="row" flexWrap="wrap" gap={1.5}>
        <Button
          variant="outlined"
          color="secondary"
          disabled={isBusy || approved.length === 0}
          onClick={() => onDisapproveAll(approved)}
        >
          Disapprove all
        </Button>
        <Button
          variant="contained"
          color="secondary"
          disableElevation
          disabled={isBusy || notApproved.length === 0}
          onClick={() => onApproveAll(notApproved)}
        >
          Approve all
        </Button>
      </Stack>
    </Stack>
  );
};

const sx = {
  panel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    px: 3,
    py: 2.5,
    mb: 3,
    borderRadius: 1,
    bgcolor: 'background.light',
  },
  hint: {
    color: (theme) => theme.customColors.grey2,
  },
};

// eslint-disable-next-line better-mutation/no-mutation
ApprovalsPanel.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  organization: PropTypes.object.isRequired,
  isBusy: PropTypes.bool.isRequired,
  onApproveAll: PropTypes.func.isRequired,
  onDisapproveAll: PropTypes.func.isRequired,
};

export default ApprovalsPanel;
