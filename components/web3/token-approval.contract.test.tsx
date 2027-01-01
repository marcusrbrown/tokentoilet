import {fireEvent, render, screen} from '@testing-library/react'
import {maxUint256, type Address} from 'viem'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {useAccount, useChainId, useEstimateGas, useReadContract, useWriteContract} from 'wagmi'
import {TokenApproval, type TokenApprovalProps} from '@/components/web3/token-approval'
import {useTransactionQueue} from '@/hooks/use-transaction-queue'
import {useWallet} from '@/hooks/use-wallet'
import type {CategorizedToken} from '@/lib/web3/token-filtering'
import {TokenCategory, TokenValueClass} from '@/lib/web3/token-filtering'
import {TokenRiskScore} from '@/lib/web3/token-metadata'

// These run the real useTokenApproval hook, so they see the arguments a wallet would be asked to sign.
vi.mock('wagmi', () => ({
  useAccount: vi.fn(),
  useChainId: vi.fn(),
  useReadContract: vi.fn(),
  useWriteContract: vi.fn(),
  useEstimateGas: vi.fn(),
}))
vi.mock('@/hooks/use-wallet', () => ({useWallet: vi.fn()}))
vi.mock('@/hooks/use-transaction-queue', () => ({useTransactionQueue: vi.fn()}))
vi.mock('react-hot-toast', () => ({default: {success: vi.fn(), error: vi.fn()}}))

const SPENDER: Address = '0x9876543210987654321098765432109876543210'
const BALANCE = BigInt('1000000000') // 1000 USDC

const token: CategorizedToken = {
  address: '0x1234567890123456789012345678901234567890',
  chainId: 1,
  symbol: 'USDC',
  name: 'USD Coin',
  decimals: 6,
  balance: BALANCE,
  formattedBalance: '1,000.00',
  category: TokenCategory.UNWANTED,
  valueClass: TokenValueClass.MEDIUM_VALUE,
  riskScore: TokenRiskScore.LOW,
  spamScore: 10,
  isVerified: true,
  estimatedValueUSD: 1000,
  analysisTimestamp: 0,
  confidenceScore: 95,
}

const writeContract = vi.fn()

function renderApproval(props: Partial<TokenApprovalProps> = {}) {
  render(<TokenApproval token={token} spender={SPENDER} showAdvanced {...props} />)
}

const field = () => screen.getByRole<HTMLInputElement>('textbox')
const type = (value: string) => fireEvent.change(field(), {target: {value}})
const click = (name: string) => fireEvent.click(screen.getByRole('button', {name}))

function signedAmount() {
  click('Approve USDC')
  expect(writeContract).toHaveBeenCalledTimes(1)
  expect(writeContract).toHaveBeenCalledWith(
    expect.objectContaining({functionName: 'approve', args: [SPENDER, expect.any(BigInt)]}),
  )
  return (writeContract.mock.calls[0]?.[0] as {args: [Address, bigint]}).args[1]
}

describe('TokenApproval: the amount passed to approve', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useAccount).mockReturnValue({address: '0x1111111111111111111111111111111111111111'} as never)
    vi.mocked(useChainId).mockReturnValue(1)
    vi.mocked(useWallet).mockReturnValue({isConnected: true, getUnsupportedNetworkError: () => null} as never)
    vi.mocked(useTransactionQueue).mockReturnValue({addTransaction: vi.fn()} as never)
    vi.mocked(useReadContract).mockReturnValue({
      data: BigInt(0),
      isLoading: false,
      refetch: vi.fn().mockResolvedValue({}),
      error: null,
    } as never)
    vi.mocked(useEstimateGas).mockReturnValue({data: BigInt(50000), isLoading: false, error: null} as never)
    vi.mocked(useWriteContract).mockReturnValue({writeContract, isPending: false} as never)
  })

  describe('is what it was before', () => {
    it('is the balance by default', () => {
      renderApproval()
      expect(signedAmount()).toBe(BALANCE)
    })

    it('is max uint256 after choosing unlimited approval', () => {
      renderApproval()
      click('Use Unlimited Approval')
      expect(signedAmount()).toBe(maxUint256)
    })

    it('is the balance again after going back to a specific amount', () => {
      renderApproval()
      click('Use Unlimited Approval')
      click('Use Specific Amount')
      expect(signedAmount()).toBe(BALANCE)
    })

    it('is the typed number in token units', () => {
      renderApproval()
      type('12.5')
      expect(signedAmount()).toBe(BigInt(12_500_000))
    })

    it('stays max uint256 under useInfiniteApproval, whatever is typed', () => {
      renderApproval({useInfiniteApproval: true})
      type('5')
      expect(signedAmount()).toBe(maxUint256)
    })

    it.each(['', 'Unlimited', '∞', 'abc'])('stays the last valid amount when the field holds %j', text => {
      renderApproval()
      type('25')
      type(text)
      expect(signedAmount()).toBe(BigInt(25_000_000))
    })
  })

  describe('is what the field says', () => {
    it('shows "Unlimited" under useInfiniteApproval and offers no specific amount', () => {
      renderApproval({useInfiniteApproval: true})
      type('5')

      expect(field()).toHaveValue('Unlimited')
      expect(field()).toBeDisabled()
      expect(screen.getByRole('button', {name: 'Use Specific Amount'})).toBeDisabled()
    })

    it('starts at "Unlimited" for a max amount and can go back to a specific one', () => {
      renderApproval({amount: maxUint256})
      expect(field()).toHaveValue('Unlimited')

      click('Use Specific Amount')

      expect(field()).toHaveValue('1000')
      expect(signedAmount()).toBe(BALANCE)
    })

    it.each(['', 'Unlimited', 'abc'])('returns to the amount that will be signed when %j is left', text => {
      renderApproval()
      type('25')
      type(text)
      expect(field()).toHaveValue(text)

      fireEvent.blur(field())

      expect(field()).toHaveValue('25')
    })

    it('leaves valid text as typed on blur', () => {
      renderApproval()
      type('25.50')
      fireEvent.blur(field())
      expect(field()).toHaveValue('25.50')
    })

    it('says "Unlimited" once the typed number is max uint256', () => {
      renderApproval()
      type('115792089237316195423570985008687907853269984665640564039457584007913129.639935')

      expect(field()).toHaveValue('Unlimited')
      expect(signedAmount()).toBe(maxUint256)
    })
  })
})
