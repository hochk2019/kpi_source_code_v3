/** Evidence from a simulated ECUS database for existing import scenarios. */
export function officialEcus(date: string, mst: string, suffixes = ['']) {
  return {
    fetchReadiness: async (numbers: string[]) => numbers.flatMap(no => suffixes.map(suffix => ({
      id: no + suffix, number: no + suffix, mst, date, channel: 'Xanh', status: 'T',
      xml: false, official: no.startsWith('3') ? 'EDC' : 'IDC', provisional: true, nextId: '',
    }))),
  };
}
