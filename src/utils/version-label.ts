/**
 * The version of a recommendation as it is read: its label (the day it was made and which of that day it is). A record from
 * before the labels has only the running number of its module.
 */
export function versionText(label: string | null | undefined, version?: number | null) {
  if (label) return label;
  return version ? `v${version}` : '-';
}
