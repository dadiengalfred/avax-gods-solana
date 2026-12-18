use super::*;
use ephemeral_rollups_sdk::anchor::{MagicProgram, PermissionProgram};

#[account]
#[derive(InitSpace)]
pub struct Ring {
    pub battle: Pubkey,
    pub players: [Pubkey; 2],
    pub hp: [u8; 2],
    pub mana: [u32; 2],
    pub attack: [u8; 2],
    pub ready: [u8; 2],
    pub round: u32,
    pub winner: u8,
    pub sealed: bool,
}
impl Ring {
    pub fn seat(&self, who: Pubkey) -> Result<usize> {
        self.players
            .iter()
            .position(|p| *p == who)
            .ok_or_else(|| error!(GameError::Participant))
    }
}
#[account]
#[derive(InitSpace)]
pub struct Veil {
    pub moves: [u8; 2],
}

#[derive(Accounts)]
pub struct OpenRing<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,constraint=battle.status==STARTED && battle.round==0 && battle.moves==[0,0])]
    pub battle: Account<'info, Battle>,
    #[account(has_one=battle,constraint=first.owner==battle.players[0])]
    pub first: Account<'info, Player>,
    #[account(has_one=battle,constraint=second.owner==battle.players[1])]
    pub second: Account<'info, Player>,
    #[account(init,payer=owner,space=8+Ring::INIT_SPACE,seeds=[b"ring",battle.key().as_ref()],bump)]
    pub ring: Account<'info, Ring>,
    #[account(init,payer=owner,space=8+Veil::INIT_SPACE,seeds=[b"veil",battle.key().as_ref()],bump)]
    pub veil: Account<'info, Veil>,
    pub system_program: Program<'info, System>,
}

#[ephemeral_rollups_sdk::anchor::delegate]
#[derive(Accounts)]
pub struct DelegateRing<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(constraint=battle.status==3)]
    pub battle: Account<'info, Battle>,
    /// CHECK: checked against the ring or veil seeds before delegation
    #[account(mut, del)]
    pub target: AccountInfo<'info>,
}

#[derive(Accounts)]
pub struct Seal<'info> {
    pub owner: Signer<'info>,
    #[account(mut,seeds=[b"ring",ring.battle.as_ref()],bump)]
    pub ring: Account<'info, Ring>,
    #[account(mut,seeds=[b"veil",ring.battle.as_ref()],bump)]
    pub veil: Account<'info, Veil>,
    /// CHECK: verified in the permission CPI.
    #[account(mut)]
    pub permission: UncheckedAccount<'info>,
    /// CHECK: MagicBlock's ephemeral rent vault.
    #[account(mut,address=ephemeral_rollups_sdk::consts::EPHEMERAL_VAULT_ID)]
    pub vault: UncheckedAccount<'info>,
    pub magic_program: Program<'info, MagicProgram>,
    pub permission_program: Program<'info, PermissionProgram>,
}
#[derive(Accounts)]
pub struct HiddenTurn<'info> {
    pub owner: Signer<'info>,
    #[account(mut,seeds=[b"ring",ring.battle.as_ref()],bump)]
    pub ring: Account<'info, Ring>,
    #[account(mut,seeds=[b"veil",ring.battle.as_ref()],bump)]
    pub veil: Account<'info, Veil>,
    pub magic_program: Program<'info, MagicProgram>,
}

#[ephemeral_rollups_sdk::anchor::commit]
#[derive(Accounts)]
pub struct ReturnRing<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,seeds=[b"ring",ring.battle.as_ref()],bump)]
    pub ring: Account<'info, Ring>,
    #[account(mut,seeds=[b"veil",ring.battle.as_ref()],bump)]
    pub veil: Account<'info, Veil>,
}
#[derive(Accounts)]
pub struct FinishRing<'info> {
    pub owner: Signer<'info>,
    #[account(mut,constraint=battle.status==3)]
    pub battle: Account<'info, Battle>,
    #[account(mut,has_one=battle,constraint=first.owner==battle.players[0])]
    pub first: Account<'info, Player>,
    #[account(mut,has_one=battle,constraint=second.owner==battle.players[1])]
    pub second: Account<'info, Player>,
    #[account(has_one=battle,seeds=[b"ring",battle.key().as_ref()],bump)]
    pub ring: Account<'info, Ring>,
}

#[derive(Accounts)]
pub struct ForfeitPrivate<'info> {
    pub owner: Signer<'info>,
    #[account(mut,constraint=battle.status==3)]
    pub battle: Account<'info, Battle>,
    #[account(mut,has_one=battle,constraint=first.owner==battle.players[0])]
    pub first: Account<'info, Player>,
    #[account(mut,has_one=battle,constraint=second.owner==battle.players[1])]
    pub second: Account<'info, Player>,
}
