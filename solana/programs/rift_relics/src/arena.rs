// Gasless online battles. Each player registers a throwaway browser key when they take
// a seat. Once both are seated, the battle and both player records move to a MagicBlock
// Ephemeral Rollup, every turn is signed there by the browser key (no fees, no wallet
// pop-ups), and the deciding turn sends everything back to Solana in the same call.
use super::*;
use ephemeral_rollups_sdk::ephem::FoldableIntentBuilder;

// How long a player who has moved waits before they can claim an idle opponent's loss.
pub const IDLE_SECONDS: i64 = 45;

#[account]
#[derive(InitSpace)]
pub struct Seats {
    pub battle: Pubkey,
    // Browser keys allowed to play for the host and the guest in this battle only.
    pub sessions: [Pubkey; 2],
    // Time of the last move, for the idle-opponent claim.
    pub moved_at: i64,
}

#[derive(Accounts)]
#[instruction(name:String)]
pub struct OpenRoom<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,constraint=player.battle==FREE @ GameError::Busy)]
    pub player: Account<'info, Player>,
    #[account(init,payer=owner,space=8+Battle::INIT_SPACE,seeds=[b"battle",name.as_bytes()],bump)]
    pub battle: Account<'info, Battle>,
    #[account(init,payer=owner,space=8+Seats::INIT_SPACE,seeds=[b"seats",battle.key().as_ref()],bump)]
    pub seats: Account<'info, Seats>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CloseRoom<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,has_one=battle)]
    pub player: Account<'info, Player>,
    #[account(mut,close=owner,constraint=battle.status==PENDING && battle.players[0]==owner.key())]
    pub battle: Account<'info, Battle>,
    #[account(mut,close=owner,has_one=battle,seeds=[b"seats",battle.key().as_ref()],bump)]
    pub seats: Account<'info, Seats>,
}

#[derive(Accounts)]
pub struct TakeSeat<'info> {
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,constraint=player.battle==FREE @ GameError::Busy)]
    pub player: Account<'info, Player>,
    #[account(mut,constraint=battle.status==PENDING && battle.players[0]!=owner.key() @ GameError::Unavailable)]
    pub battle: Account<'info, Battle>,
    #[account(mut,has_one=battle,seeds=[b"seats",battle.key().as_ref()],bump)]
    pub seats: Account<'info, Seats>,
}

// Hands one account of a started gasless battle to the rollup: 0 the battle, 1 the host's
// player record, 2 the guest's, 3 the seats. The guest's join transaction sends all four.
#[ephemeral_rollups_sdk::anchor::delegate]
#[derive(Accounts)]
pub struct DelegateSeat<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: read by hand below, because it may also be the account being delegated.
    pub battle: UncheckedAccount<'info>,
    /// CHECK: checked against the seeds for `kind` before delegation.
    #[account(mut, del)]
    pub target: AccountInfo<'info>,
}

// Signed on the rollup by a player's browser key or wallet.
#[ephemeral_rollups_sdk::anchor::commit]
#[derive(Accounts)]
pub struct ArenaTurn<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(mut,constraint=battle.status==STARTED || battle.status==ENDED @ GameError::Unavailable)]
    pub battle: Account<'info, Battle>,
    #[account(mut,has_one=battle,constraint=first.owner==battle.players[0])]
    pub first: Account<'info, Player>,
    #[account(mut,has_one=battle,constraint=second.owner==battle.players[1])]
    pub second: Account<'info, Player>,
    #[account(mut,has_one=battle,seeds=[b"seats",battle.key().as_ref()],bump)]
    pub seats: Account<'info, Seats>,
}

impl<'info> ArenaTurn<'info> {
    pub fn seat(&self) -> Result<usize> {
        let who = self.signer.key();
        (0..2)
            .find(|&i| who == self.seats.sessions[i] || who == self.battle.players[i])
            .ok_or_else(|| error!(GameError::Participant))
    }
    // Writes all four accounts and returns them to Solana.
    pub fn settle(&mut self) -> Result<()> {
        self.battle.exit(&crate::ID)?;
        self.first.exit(&crate::ID)?;
        self.second.exit(&crate::ID)?;
        self.seats.exit(&crate::ID)?;
        ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder::new(
            self.signer.to_account_info(),
            self.magic_context.to_account_info(),
            self.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[
            self.battle.to_account_info(),
            self.first.to_account_info(),
            self.second.to_account_info(),
            self.seats.to_account_info(),
        ])
        .build_and_invoke()?;
        Ok(())
    }
}
