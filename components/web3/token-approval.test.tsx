import {fireEvent, render, screen} from '@testing-library/react'
import {formatUnits, maxUint96, maxUint256} from 'viem'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {TokenApproval} from '@/components/web3/token-approval'
import type {UseTokenApprovalReturn} from '@/hooks/use-token-approval'
// Import the mocked function
import {useTokenApproval} from '@/hooks/use-token-approval'
import type {CategorizedToken} from '@/lib/web3/token-filtering'
import {TokenCategory, TokenValueClass} from '@/lib/web3/token-filtering'
import {TokenRiskScore} from '@/lib/web3/token-metadata'

// Mock the useTokenApproval hook
vi.mock('@/hooks/use-token-approval', () => ({
  useTokenApproval: vi.fn(),
}))

// Mock react-hot-toast
vi.mock('react-hot-toast', () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
    loading: vi.fn(),
  },
}))

const mockUseTokenApproval = vi.mocked(useTokenApproval)

describe('TokenApproval', () => {
  const mockToken: CategorizedToken = {
    address: '0x1234567890123456789012345678901234567890',
    chainId: 1,
    symbol: 'TEST',
    name: 'Test Token',
    decimals: 18,
    balance: BigInt('1000000000000000000'), // 1 ETH
    formattedBalance: '1.00',
    category: TokenCategory.UNWANTED,
    valueClass: TokenValueClass.MEDIUM_VALUE,
    riskScore: TokenRiskScore.LOW,
    spamScore: 10,
    isVerified: true,
    estimatedValueUSD: 50,
    analysisTimestamp: Date.now(),
    confidenceScore: 95,
  }

  const defaultProps = {
    token: mockToken,
    spender: '0x9876543210987654321098765432109876543210' as `0x${string}`,
    amount: BigInt('1000000000000000000'), // 1 ETH in wei
  }

  const baseMockReturn: UseTokenApprovalReturn = {
    approvalState: {
      isApproved: false,
      currentAllowance: BigInt('0'),
      approvalAmount: BigInt('1000000000000000000'),
      isLoading: false,
      isPending: false,
      error: null,
    },
    gasEstimate: {
      gasLimit: BigInt('21000'),
      gasPrice: null,
      maxFeePerGas: null,
      maxPriorityFeePerGas: null,
      totalCost: null,
      totalCostFormatted: '',
      error: null,
      isLoading: false,
    },
    approve: vi.fn(),
    checkAllowance: vi.fn(),
    resetApprovalState: vi.fn(),
    setApprovalAmount: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockUseTokenApproval.mockReturnValue(baseMockReturn)
  })

  describe('Initial State', () => {
    it('renders token approval component', () => {
      render(<TokenApproval {...defaultProps} />)

      // Check for the header text in h3 element
      expect(screen.getByRole('heading', {level: 3})).toHaveTextContent('Approve TEST')
      expect(screen.getByText('Allow contract to spend your tokens')).toBeInTheDocument()
    })

    it('shows approve button when not approved', () => {
      render(<TokenApproval {...defaultProps} />)

      expect(screen.getByRole('button', {name: /approve test/i})).toBeInTheDocument()
    })
  })

  describe('Unlimited amounts', () => {
    const renderWith = (approvalState: Partial<UseTokenApprovalReturn['approvalState']>, decimals = 18) => {
      mockUseTokenApproval.mockReturnValue({
        ...baseMockReturn,
        approvalState: {...baseMockReturn.approvalState, ...approvalState},
      })
      render(<TokenApproval {...defaultProps} token={{...mockToken, decimals}} showAdvanced />)
      return {
        field: screen.getByRole('textbox'),
        allowance: screen.getByText('Current Allowance').nextElementSibling,
      }
    }

    it.each([0, 6, 8, 18])('says "Unlimited" for max uint256 with %i decimals', decimals => {
      const {field, allowance} = renderWith({approvalAmount: maxUint256, currentAllowance: maxUint256}, decimals)

      expect(field).toHaveValue('Unlimited')
      expect(allowance).toHaveTextContent(/^Unlimited TEST$/)
    })

    it.each([
      ['an unlimited amount', maxUint256, 'Use Specific Amount'],
      ['a specific amount', BigInt(1), 'Use Unlimited Approval'],
    ])('uses one word, "unlimited", for %s', (_, approvalAmount, toggle) => {
      renderWith({approvalAmount})

      expect(screen.getByRole('button', {name: toggle})).toBeInTheDocument()
      expect(screen.getByText(/or use unlimited approval for convenience/)).toBeInTheDocument()
      expect(screen.queryByText('Unlimited approval selected') !== null).toBe(approvalAmount === maxUint256)
      expect(document.body).not.toHaveTextContent(/infinite/i)
    })

    it.each([
      ['one below max uint256', maxUint256 - BigInt(1), 6],
      ['max uint96', maxUint96, 18],
    ])('shows the number for %s', (_, amount, decimals) => {
      const {field, allowance} = renderWith({approvalAmount: amount, currentAllowance: amount}, decimals)

      expect(field).toHaveValue(formatUnits(amount, decimals))
      expect(allowance).toHaveTextContent(`${formatUnits(amount, decimals)} TEST`)
    })
  })

  describe('Loading States', () => {
    it('shows loading state when approval is pending', () => {
      mockUseTokenApproval.mockReturnValue({
        ...baseMockReturn,
        approvalState: {
          ...baseMockReturn.approvalState,
          isPending: true,
        },
      })

      render(<TokenApproval {...defaultProps} />)

      // Check for disabled button specifically (more specific than text search)
      const button = screen.getByRole('button', {name: /approving/i})
      expect(button).toBeDisabled()

      // Check that there's a loading indicator somewhere
      expect(screen.getAllByText('Approving...')).toHaveLength(2) // Badge + button
    })
  })

  describe('User Interactions', () => {
    it('calls approve when button is clicked', async () => {
      const mockApprove = vi.fn()
      mockUseTokenApproval.mockReturnValue({
        ...baseMockReturn,
        approve: mockApprove,
      })

      render(<TokenApproval {...defaultProps} />)

      const approveButton = screen.getByRole('button', {name: /approve/i})
      fireEvent.click(approveButton)

      expect(mockApprove).toHaveBeenCalled()
    })
  })
})
