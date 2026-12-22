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

import { partition } from 'lodash-es';
import { CREDENTIAL_TYPES_IDS, serviceTypeTitlesMap } from './serviceTypes.js';

export const formatServiceCount = (count) => `${count} ${count === 1 ? 'service' : 'services'}`;

export const getServiceTitle = (service) => {
  if (service.type === 'VlcContactIssuer_v1') {
    if (service.credentialTypes?.includes('EmailV1.0')) {
      return 'Primary Source Email Issuer (eg. Email Service Provider)';
    }
    return 'Primary Source Phone Issuer (eg. Telco)';
  }
  return serviceTypeTitlesMap[service.type] || service.type;
};

export const isCredentialAgent = ({ type }) =>
  type === CREDENTIAL_TYPES_IDS.VLC_CREDENTIAL_AGENT_OPERATOR;

export const splitServicesByApproval = ({ services, activatedServiceIds }) => {
  const [approved, notApproved] = partition(services, ({ id }) =>
    activatedServiceIds?.includes(id),
  );
  return { approved, notApproved };
};
