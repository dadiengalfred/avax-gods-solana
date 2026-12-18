use super::*;

#[account]
#[derive(InitSpace)]
pub struct Solo {
    pub owner: Pubkey,
    pub nonce: u32,
    pub round: u32,
    pub status: u8, // 1 playing, 2 victory, 3 defeat, 4 forfeited
    pub health: [u8; 2],
    pub mana: [u32; 2],
    pub attack: [u8; 2],
    pub last_cpu: u8,
    // Browser key allowed to sign rollup turns for this match only.
    pub session: Pubkey,
    // Relic carried into the match and the health it granted.
    pub relic: Pubkey,
    pub bonus: u8,
}

impl Solo {
    pub fn roll(&mut self) -> Result<()> {
        let hash = solana_sha256_hasher::hashv(&[
            self.owner.as_ref(),
            &self.nonce.to_le_bytes(),
            &self.round.to_le_bytes(),
            &Clock::get()?.slot.to_le_bytes(),
        ])
        .to_bytes();
        self.attack = [hash[0], hash[1]].map(|v| match v % 10 {
            0 => 5,
            n => n,
        });
        Ok(())
    }
    pub fn turn(&mut self, choice: u8) -> Result<()> {
        require!(choice == 1 || choice == 2, GameError::Choice);
        require!(choice != 1 || self.mana[0] >= 3, GameError::Mana);
        let odds = if self.attack[1] >= 6 {
            85
        } else if self.mana[1] < 6 {
            35
        } else {
            55
        };
        let byte = solana_sha256_hasher::hashv(&[
            self.owner.as_ref(),
            &Clock::get()?.slot.to_le_bytes(),
            &self.round.to_le_bytes(),
        ])
        .to_bytes()[0];
        self.last_cpu = if self.mana[1] < 3 {
            2
        } else if self.attack[1] >= self.health[0]
            || self.mana[0] < 3
            || u16::from(byte) * 100 < odds * 256
        {
            1
        } else {
            2
        };
        let moves = [choice, self.last_cpu];
        for i in 0..2 {
            let shield = if moves[i] == 2 {
                10 - self.attack[i]
            } else {
                0
            };
            if moves[1 - i] == 1 {
                self.health[i] =
                    self.health[i].saturating_sub(self.attack[1 - i].saturating_sub(shield));
            }
            self.mana[i] = if moves[i] == 1 {
                self.mana[i] - 3
            } else {
                self.mana[i].saturating_add(3)
            };
        }
        self.round += 1;
        // Simultaneous knockout goes to the player, like the host-first PvP rule.
        if self.health[1] == 0 {
            self.status = 2
        } else if self.health[0] == 0 {
            self.status = 3
        } else {
            self.roll()?
        }
        Ok(())
    }
}

#[derive(Accounts)]
pub struct StartSolo<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    // Players stuck on a pre-upgrade solo match are released here.
    #[account(mut,has_one=owner,constraint=player.battle==FREE || player.battle==Pubkey::find_program_address(&[b"solo",owner.key().as_ref()],&crate::ID).0 @ GameError::Busy)]
    pub player: Account<'info, Player>,
    #[account(init_if_needed,payer=owner,space=8+Solo::INIT_SPACE,seeds=[b"duel",owner.key().as_ref()],bump)]
    pub solo: Account<'info, Solo>,
    #[account(constraint=relic.owner==owner.key() && relic.rarity>0 && relic.ask==0 @ GameError::Equip)]
    pub relic: Option<Account<'info, Relic>>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct SoloTurn<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,seeds=[b"duel",owner.key().as_ref()],bump)]
    pub solo: Account<'info, Solo>,
}

#[account]
#[derive(InitSpace)]
pub struct Relic {
    pub owner: Pubkey,
    pub origin: Pubkey,
    pub edition: u32,
    pub art: u8,
    pub rarity: u8,
    pub ask: u64,
    pub sales: u32,
    pub last_price: u64,
}
#[derive(Accounts)]
pub struct ListRelic<'info> {
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner)]
    pub relic: Account<'info, Relic>,
}
#[derive(Accounts)]
pub struct BuyRelic<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(mut)]
    pub relic: Account<'info, Relic>,
    #[account(mut,address=relic.owner)]
    pub seller: SystemAccount<'info>,
    /// Wallet that won the card in battle. Receives the creator royalty.
    #[account(mut,address=relic.origin)]
    pub origin: SystemAccount<'info>,
    #[account(mut,seeds=[b"vault"],bump)]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[ephemeral_rollups_sdk::anchor::vrf_callback]
#[derive(Accounts)]
pub struct Reveal<'info> {
    #[account(mut,constraint=relic.rarity==0 @ GameError::Unavailable)]
    pub relic: Account<'info, Relic>,
}

#[ephemeral_rollups_sdk::anchor::delegate]
#[derive(Accounts)]
pub struct DelegateSolo<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: wallet-bound PDA verified by seeds.
    #[account(mut,del,seeds=[b"duel",owner.key().as_ref()],bump)]
    pub solo: AccountInfo<'info>,
}

// Signed on the rollup by the wallet or by the match's session key.
#[ephemeral_rollups_sdk::anchor::commit]
#[derive(Accounts)]
pub struct FastTurn<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(mut,seeds=[b"duel",solo.owner.as_ref()],bump,constraint=signer.key()==solo.owner || signer.key()==solo.session @ GameError::Participant)]
    pub solo: Account<'info, Solo>,
}
