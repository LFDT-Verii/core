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

import { useMemo, useState } from 'react';
import { Navigate } from 'react-router';
import {
  Box,
  Button,
  Container,
  OutlinedInput,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PropTypes from 'prop-types';
import { useGetList, useRedirect } from 'react-admin';
import InfoBlock from '@/components/common/infoBlock.jsx';
import OrganizationAvatar from '@/components/common/OrganizationAvatar.jsx';
import Loading from '@/components/Loading.jsx';
import useSelectedOrganization from '@/state/selectedOrganizationState.js';
import useIsSuperuser from '@/utils/auth/useIsSuperuser.js';
import useCountryCodes from '@/utils/countryCodes.js';
import { getHost } from '@/utils/index.jsx';
import { getServiceTitle, splitServicesByApproval } from '@/utils/organizationServices.js';

const ROWS_PER_PAGE = 10;

const FILTERS = [
  { label: 'Not approved', matches: ({ notApproved }) => notApproved.length > 0 },
  { label: 'Can be deleted', matches: ({ approved }) => approved.length === 0 },
  { label: 'All', matches: () => true },
];

const AllOrganizations = () => {
  const isSuperuser = useIsSuperuser();
  const { data: organizations, isLoading } = useGetList('organizations');

  if (isSuperuser === false) {
    return <Navigate to="/" replace />;
  }

  if (!isSuperuser || isLoading) {
    return <Loading sx={{ pt: '60px' }} />;
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 5 }}>
      <Typography variant="h3" component="h1">
        All organizations
      </Typography>
      <Typography variant="subtitle1" component="p" sx={{ mt: 1, mb: 3 }}>
        Approve services, or delete organizations that have none approved.
      </Typography>
      {organizations ? (
        <OrganizationsList organizations={organizations} />
      ) : (
        <InfoBlock text="The organizations couldn’t be loaded. Reload the page to try again." />
      )}
    </Container>
  );
};

const OrganizationsList = ({ organizations }) => {
  const [filter, setFilter] = useState(FILTERS[0]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const rows = useMemo(
    () =>
      organizations.map((organization) => ({
        ...organization,
        ...splitServicesByApproval(organization),
      })),
    [organizations],
  );

  if (!organizations.length) {
    return <EmptyRegistry />;
  }

  const matchingRows = rows.filter((row) => filter.matches(row) && isNameMatch(row, search));
  const firstRow = page * ROWS_PER_PAGE;

  const handleFilterChange = (nextFilter) => {
    setFilter(nextFilter);
    setPage(0);
  };

  const handleSearchChange = (event) => {
    setSearch(event.target.value);
    setPage(0);
  };

  return (
    <>
      <Stack sx={sx.toolbar}>
        <Stack role="group" aria-label="Filter organizations" sx={sx.filters}>
          {FILTERS.map((item) => (
            <Button
              key={item.label}
              variant={item === filter ? 'contained' : 'outlined'}
              color="secondary"
              disableElevation
              aria-pressed={item === filter}
              onClick={() => handleFilterChange(item)}
              sx={sx.filter}
            >
              {item.label}{' '}
              <Box component="span" sx={{ fontWeight: 400 }}>
                {rows.filter(item.matches).length}
              </Box>
            </Button>
          ))}
        </Stack>
        <OutlinedInput
          type="search"
          placeholder="Search by name"
          value={search}
          onChange={handleSearchChange}
          startAdornment={<SearchIcon />}
          slotProps={{ input: { 'aria-label': 'Search by organization name' } }}
          sx={sx.search}
        />
      </Stack>
      {matchingRows.length ? (
        <>
          <OrganizationsTable rows={matchingRows.slice(firstRow, firstRow + ROWS_PER_PAGE)} />
          <Stack sx={sx.footer}>
            <Typography variant="pm">Newest first</Typography>
            <TablePagination
              component="div"
              count={matchingRows.length}
              page={page}
              onPageChange={(event, nextPage) => setPage(nextPage)}
              rowsPerPage={ROWS_PER_PAGE}
              rowsPerPageOptions={[]}
            />
          </Stack>
        </>
      ) : (
        <Typography sx={{ py: 6, textAlign: 'center' }}>No organizations found.</Typography>
      )}
    </>
  );
};

// eslint-disable-next-line better-mutation/no-mutation
OrganizationsList.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  organizations: PropTypes.array.isRequired,
};

const EmptyRegistry = () => {
  const redirect = useRedirect();

  return (
    <Stack alignItems="center" gap={3} sx={{ py: 6 }}>
      <Typography>There are no organizations yet.</Typography>
      <Button
        variant="contained"
        color="secondary"
        disableElevation
        onClick={() => redirect('create', 'organizations')}
      >
        Add organization
      </Button>
    </Stack>
  );
};

const isNameMatch = ({ profile }, search) =>
  profile.name.toLowerCase().includes(search.trim().toLowerCase());

const OrganizationsTable = ({ rows }) => {
  const { getCountryNameByCode } = useCountryCodes();
  const [, setDid] = useSelectedOrganization();
  const redirect = useRedirect();

  const handleReview = (did) => {
    setDid(did);
    redirect('/services');
  };

  return (
    <TableContainer sx={sx.tableContainer}>
      <Table sx={sx.table}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ width: '34%' }}>Organization</TableCell>
            <TableCell sx={{ width: '15%' }}>Country</TableCell>
            <TableCell sx={{ width: '24%' }}>Not approved</TableCell>
            <TableCell sx={{ width: '13%' }}>Approved</TableCell>
            <TableCell sx={{ width: '14%' }} aria-label="Action" />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ id, profile, approved, notApproved }) => (
            <TableRow key={id}>
              <TableCell component="th" scope="row">
                <Stack direction="row" alignItems="center" gap={1.5}>
                  <Box aria-hidden>
                    <OrganizationAvatar size={36} name={profile.name} logo={profile.logo} />
                  </Box>
                  <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Box sx={{ fontWeight: 600 }}>{profile.name}</Box>
                    <Box sx={sx.host}>{getHost(profile.website)}</Box>
                  </Box>
                </Stack>
              </TableCell>
              <TableCell>
                {profile.location?.countryCode &&
                  getCountryNameByCode(profile.location.countryCode)}
              </TableCell>
              <TableCell>
                {notApproved.map((service) => (
                  <Box key={service.id}>{getServiceTitle(service)}</Box>
                ))}
              </TableCell>
              <TableCell>{`${approved.length} of ${approved.length + notApproved.length}`}</TableCell>
              <TableCell align="right">
                <Button
                  variant="outlined"
                  color="secondary"
                  aria-label={`Review ${profile.name}`}
                  onClick={() => handleReview(id)}
                >
                  Review
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

// eslint-disable-next-line better-mutation/no-mutation
OrganizationsTable.propTypes = {
  // eslint-disable-next-line react/forbid-prop-types
  rows: PropTypes.array.isRequired,
};

const sx = {
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    mb: 3,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 1,
  },
  filter: {
    gap: 1,
    px: 2,
    borderRadius: '20px',
    minHeight: 40,
    textTransform: 'none',
    fontVariantNumeric: 'tabular-nums',
  },
  search: {
    flex: '0 1 280px',
    gap: 1,
    pl: 1.5,
    '& svg': { color: 'text.secondary' },
    '& input': { px: 0, py: 1.25 },
  },
  // Without this the table's minimum width widens the whole page instead of scrolling here.
  tableContainer: { contain: 'inline-size' },
  table: {
    minWidth: 760,
    '& th, & td': { fontSize: 14, lineHeight: '20px', py: 1.75 },
    '& thead th': { bgcolor: 'background.light', fontSize: 13, fontWeight: 600, py: 1.5 },
    '& td': { fontVariantNumeric: 'tabular-nums' },
  },
  host: {
    color: (theme) => theme.customColors.grey2,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    mt: 2,
  },
};

export default AllOrganizations;
