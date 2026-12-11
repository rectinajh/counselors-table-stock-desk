/** Base Builder Code attribution (ERC-8021 data suffix). */
export const BUILDER_CODE = 'bc_cn1394js'
export const DATA_SUFFIX =
  '0x62635f636e313339346a730b0080218021802180218021802180218021'

const SUFFIX_HEX = DATA_SUFFIX.replace(/^0x/i, '').toLowerCase()

/**
 * Append Builder Code suffix to calldata and send via signer.
 * Contracts ignore the suffix; Base indexers attribute the tx to BUILDER_CODE.
 */
export async function sendAttributed(signer, contract, method, args = []) {
  if (!signer) throw new Error('Wallet not connected')
  const populated = await contract[method].populateTransaction(...args)
  let data = populated.data || '0x'
  const bare = data.replace(/^0x/i, '').toLowerCase()
  if (!bare.endsWith(SUFFIX_HEX)) {
    data = `0x${bare}${SUFFIX_HEX}`
  }
  return signer.sendTransaction({
    to: populated.to,
    data,
    value: populated.value ?? 0n,
  })
}
