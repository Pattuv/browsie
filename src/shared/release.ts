import { version } from '../../package.json';

// Which Browsie this is. The version card shows it, and Browsie says it when asked.
// The number comes from package.json; the name and stage are set here for each release.
export const RELEASE = { name: 'Cirrus', version, stage: 'beta' };
