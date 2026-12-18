use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, spl_token::instruction::AuthorityType, Mint, Token, TokenAccount},
};

declare_id!("7ikpaNADxnUhvxC39ty9pDwfHpLfgxBvMzkis4yDF1zf");

const FREE: Pubkey = Pubkey::new_from_array([0; 32]);
const PENDING: u8 = 0;
const STARTED: u8 = 1;
const ENDED: u8 = 2;

mod private;
use private::*;
mod solo;
use solo::*;
mod arena;
use arena::*;
#[ephemeral_rollups_sdk::anchor::ephemeral]
#[program]
pub mod rift_relics {
    use super::*;
    pub fn open_ring(ctx: Context<OpenRing>) -> Result<()> {
        let a = ctx.accounts;
        a.battle.seat(a.owner.key())?;
        a.battle.status = 3;
        let r = &mut a.ring;
        r.battle = a.battle.key();
        r.players = a.battle.players;
        r.hp = [25; 2];
        r.mana = [10; 2];
        r.attack = [a.first.attack, a.second.attack];
        // The delegated PDA itself pays ephemeral permission rent.
        anchor_lang::system_program::transfer(
            CpiContext::new(
                a.system_program.key(),
                anchor_lang::system_program::Transfer {
                    from: a.owner.to_account_info(),
                    to: a.veil.to_account_info(),
                },
            ),
            2_000_000,
        )?;
        Ok(())
    }
    pub fn delegate_ring(ctx: Context<DelegateRing>, hidden: bool) -> Result<()> {
        let a = ctx.accounts;
        a.battle.seat(a.owner.key())?;
        let key = a.battle.key();
        let seed = if hidden { b"veil" } else { b"ring" };
        let seeds: &[&[u8]] = &[seed, key.as_ref()];
        require_keys_eq!(
            a.target.key(),
            Pubkey::find_program_address(seeds, &crate::ID).0
        );
        a.delegate_target(
            &a.owner,
            seeds,
            ephemeral_rollups_sdk::cpi::DelegateConfig {
                validator: Some(pubkey!("MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo")),
                commit_frequency_ms: u32::MAX,
            },
        )?;
        Ok(())
    }
    pub fn seal(ctx: Context<Seal>) -> Result<()> {
        use ephemeral_rollups_sdk::access_control::{
            instructions::CreateEphemeralPermissionCpi, structs::EphemeralMembersArgs,
        };
        let a = ctx.accounts;
        a.ring.seat(a.owner.key())?;
        require!(!a.ring.sealed, GameError::Busy);
        let seeds: &[&[u8]] = &[b"veil", a.ring.battle.as_ref(), &[ctx.bumps.veil]];
        CreateEphemeralPermissionCpi {
            payer: a.veil.to_account_info(),
            permissioned_account: a.veil.to_account_info(),
            permission: a.permission.to_account_info(),
            vault: a.vault.to_account_info(),
            magic_program: a.magic_program.to_account_info(),
            permission_program: a.permission_program.to_account_info(),
            args: EphemeralMembersArgs {
                is_private: true,
                members: vec![],
            },
        }
        .invoke_signed(&[seeds])?;
        a.ring.sealed = true;
        Ok(())
    }
    pub fn hidden_turn(ctx: Context<HiddenTurn>, choice: u8, round: u32) -> Result<()> {
        let a = ctx.accounts;
        let r = &mut a.ring;
        let i = r.seat(a.owner.key())?;
        require!(
            r.sealed && r.winner == 0 && round == r.round,
            GameError::Unavailable
        );
        if choice == 0 {
            r.winner = (2 - i) as u8;
            a.veil.moves = [0; 2];
            return Ok(());
        }
        require!(r.ready[i] == 0 && matches!(choice, 1 | 2), GameError::Moved);
        require!(choice != 1 || r.mana[i] >= 3, GameError::Mana);
        a.veil.moves[i] = choice;
        r.ready[i] = 1;
        if r.ready == [1, 1] {
            let moves = a.veil.moves;
            let entropy = solana_sha256_hasher::hashv(&[
                r.battle.as_ref(),
                &Clock::get()?.slot.to_le_bytes(),
                &round.to_le_bytes(),
            ])
            .to_bytes();
            for j in 0..2 {
                let shield = if moves[j] == 2 { 10 - r.attack[j] } else { 0 };
                if moves[1 - j] == 1 {
                    r.hp[j] = r.hp[j].saturating_sub(r.attack[1 - j].saturating_sub(shield))
                }
                r.mana[j] = if moves[j] == 1 {
                    r.mana[j] - 3
                } else {
                    r.mana[j].saturating_add(3)
                };
            }
            r.winner = if r.hp[1] == 0 {
                1
            } else if r.hp[0] == 0 {
                2
            } else {
                0
            };
            r.attack = [entropy[0], entropy[1]].map(|n| match n % 10 {
                0 => 5,
                v => v,
            });
            r.ready = [0; 2];
            r.round += 1;
            a.veil.moves = [0; 2];
        }
        Ok(())
    }
    pub fn return_ring(ctx: Context<ReturnRing>) -> Result<()> {
        let a = ctx.accounts;
        a.ring.seat(a.owner.key())?;
        require!(
            a.ring.winner != 0 && a.veil.moves == [0, 0],
            GameError::Busy
        );
        ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder::new(
            a.owner.to_account_info(),
            a.magic_context.to_account_info(),
            a.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[a.ring.to_account_info(), a.veil.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
    pub fn finish_ring(ctx: Context<FinishRing>) -> Result<()> {
        let a = ctx.accounts;
        a.ring.seat(a.owner.key())?;
        require!(a.ring.winner != 0, GameError::Busy);
        a.battle.round = a.ring.round;
        a.battle
            .finish((a.ring.winner - 1) as usize, &mut a.first, &mut a.second);
        Ok(())
    }
    // Index zero registers the player. Later indices mint replacement cards between battles.
    pub fn mint_card(ctx: Context<MintCard>, index: u32, name: String) -> Result<()> {
        valid(&name)?;
        let p = &mut ctx.accounts.player;
        require!(p.count == index && p.battle == FREE, GameError::Busy);
        if index == 0 {
            p.owner = ctx.accounts.owner.key();
            p.name = name.clone();
            p.reset();
        }
        p.count = p.count.checked_add(1).ok_or(GameError::Busy)?;
        p.card_name = name;
        p.mint = ctx.accounts.mint.key();
        p.kind = 0;
        p.roll()?;
        let program = ctx.accounts.token_program.key();
        let authority = ctx.accounts.owner.to_account_info();
        let mint = ctx.accounts.mint.to_account_info();
        token::mint_to(
            CpiContext::new(
                program,
                token::MintTo {
                    mint: mint.clone(),
                    to: ctx.accounts.ata.to_account_info(),
                    authority: authority.clone(),
                },
            ),
            1,
        )?;
        token::set_authority(
            CpiContext::new(
                program,
                token::SetAuthority {
                    current_authority: authority,
                    account_or_mint: mint,
                },
            ),
            AuthorityType::MintTokens,
            None,
        )
    }

    pub fn create_battle(ctx: Context<CreateBattle>, name: String) -> Result<()> {
        valid(&name)?;
        let b = &mut ctx.accounts.battle;
        b.name = name;
        b.players[0] = ctx.accounts.owner.key();
        ctx.accounts.player.battle = b.key();
        Ok(())
    }

    pub fn cancel_battle(ctx: Context<CancelBattle>) -> Result<()> {
        ctx.accounts.player.battle = FREE;
        Ok(())
    }

    pub fn join_battle(ctx: Context<JoinBattle>) -> Result<()> {
        let battle = &mut ctx.accounts.battle;
        battle.players[1] = ctx.accounts.owner.key();
        battle.status = STARTED;
        ctx.accounts.player.battle = battle.key();
        Ok(())
    }

    pub fn play(ctx: Context<Play>, choice: u8, round: u32) -> Result<()> {
        let battle = &mut ctx.accounts.battle;
        let i = battle.seat(ctx.accounts.owner.key())?;
        let first = &mut ctx.accounts.first;
        let second = &mut ctx.accounts.second;
        require!(
            battle.round == round && battle.moves[i] == 0,
            GameError::Moved
        );
        require!(choice == 1 || choice == 2, GameError::Choice);
        let mana = if i == 0 { first.mana } else { second.mana };
        require!(choice != 1 || mana >= 3, GameError::Mana);
        battle.moves[i] = choice;
        if !battle.moves.contains(&0) {
            battle.resolve(first, second);
            first.roll()?;
            second.roll()?;
        }
        Ok(())
    }

    // A won card adds health: common +3, rare +6, legendary +10. Listed cards cannot fight.
    pub fn start_solo(ctx: Context<StartSolo>, nonce: u32, session: Pubkey) -> Result<()> {
        let a = ctx.accounts;
        let s = &mut a.solo;
        require!(
            s.status != 1 && s.status != 2 && nonce == s.nonce,
            GameError::Moved
        );
        a.player.battle = FREE;
        s.owner = a.owner.key();
        s.session = session;
        s.nonce += 1;
        s.round = 0;
        s.last_cpu = 0;
        s.status = 1;
        (s.relic, s.bonus) = match &a.relic {
            Some(r) => (r.key(), [0, 3, 6, 10][r.rarity.min(3) as usize]),
            None => (FREE, 0),
        };
        s.health = [25 + s.bonus, 25];
        s.mana = [10; 2];
        s.roll()?;
        Ok(())
    }
    pub fn solo_turn(ctx: Context<SoloTurn>, nonce: u32, round: u32, choice: u8) -> Result<()> {
        let s = &mut ctx.accounts.solo;
        require!(
            s.status == 1 && s.nonce == nonce && s.round == round,
            GameError::Moved
        );
        if choice == 0 {
            s.status = 4
        } else {
            s.turn(choice)?
        }
        Ok(())
    }
    pub fn delegate_solo(ctx: Context<DelegateSolo>) -> Result<()> {
        ctx.accounts.delegate_solo(
            &ctx.accounts.owner,
            &[b"duel", ctx.accounts.owner.key().as_ref()],
            ephemeral_rollups_sdk::cpi::DelegateConfig {
                validator: Some(pubkey!("MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e")),
                ..Default::default()
            },
        )?;
        Ok(())
    }
    // The deciding turn commits the result and returns the match to Solana in the same call.
    pub fn fast_turn(ctx: Context<FastTurn>, nonce: u32, round: u32, choice: u8) -> Result<()> {
        let a = ctx.accounts;
        let s = &mut a.solo;
        require!(
            s.status == 1 && s.nonce == nonce && s.round == round,
            GameError::Moved
        );
        if choice == 0 {
            s.status = 4
        } else {
            s.turn(choice)?
        }
        if s.status != 1 {
            s.exit(&crate::ID)?;
            ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder::new(
                a.signer.to_account_info(),
                a.magic_context.to_account_info(),
                a.magic_program.to_account_info(),
            )
            .commit_and_undelegate(&[s.to_account_info()])
            .build_and_invoke()?;
        }
        Ok(())
    }
    pub fn return_solo(ctx: Context<FastTurn>) -> Result<()> {
        let a = ctx.accounts;
        require!(a.solo.status != 1, GameError::Busy);
        ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder::new(
            a.signer.to_account_info(),
            a.magic_context.to_account_info(),
            a.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[a.solo.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
    pub fn claim_relic(ctx: Context<ClaimRelic>) -> Result<()> {
        let s = &mut ctx.accounts.solo;
        let r = &mut ctx.accounts.relic;
        r.owner = s.owner;
        r.origin = s.owner;
        r.edition = s.nonce;
        use ephemeral_rollups_sdk::vrf::{
            consts::program_identity_pubkey,
            instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
            types::SerializableAccountMeta,
        };
        const IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);
        let params = RequestRandomnessParams {
            payer: s.owner,
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: crate::ID,
            callback_discriminator: crate::instruction::RevealCard::DISCRIMINATOR.to_vec(),
            caller_seed: r.key().to_bytes(),
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: r.key(),
                is_signer: false,
                is_writable: true,
            }]),
            ..Default::default()
        };
        s.status = 5;
        let ix = create_request_randomness_ix_const(params, IDENTITY);
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.owner.to_account_info(), &ix)?;
        Ok(())
    }
    pub fn reveal_card(ctx: Context<Reveal>, randomness: [u8; 32]) -> Result<()> {
        let r = &mut ctx.accounts.relic;
        // Rejection sampling keeps all 30 artworks equally likely.
        r.art = randomness[..31]
            .iter()
            .find(|&&v| v < 240)
            .copied()
            .unwrap_or(0)
            % 30;
        r.rarity = match randomness[31] {
            0..=12 => 3,
            13..=63 => 2,
            _ => 1,
        };
        Ok(())
    }
    pub fn list_relic(ctx: Context<ListRelic>, ask: u64) -> Result<()> {
        require!(
            ctx.accounts.relic.rarity > 0 && ask <= 1_000_000_000,
            GameError::Listing
        );
        ctx.accounts.relic.ask = ask;
        Ok(())
    }
    // 2.5% to the fee vault, 2.5% royalty to the wallet that won the card, the rest to the seller.
    pub fn buy_relic(ctx: Context<BuyRelic>, price: u64) -> Result<()> {
        let a = ctx.accounts;
        let r = &mut a.relic;
        require!(
            r.ask > 0 && r.ask == price && a.buyer.key() != r.owner,
            GameError::Listing
        );
        let fee = price / 40;
        let royalty = if r.origin == r.owner { 0 } else { price / 40 };
        // The first sale also funds the vault's rent-exempt minimum.
        let rent = Rent::get()?.minimum_balance(0).saturating_sub(a.vault.lamports());
        let (from, program) = (a.buyer.to_account_info(), a.system_program.key());
        pay(program, &from, a.vault.to_account_info(), fee + rent)?;
        pay(program, &from, a.origin.to_account_info(), royalty)?;
        pay(program, &from, a.seller.to_account_info(), price - fee - royalty)?;
        r.owner = a.buyer.key();
        r.ask = 0;
        r.sales += 1;
        r.last_price = price;
        Ok(())
    }
    // A broken TEE session can only be abandoned as a loss by its signer.
    // The opponent wins and a late commit cannot settle the battle again.
    pub fn forfeit_private(ctx: Context<ForfeitPrivate>) -> Result<()> {
        let a = ctx.accounts;
        let loser = a.battle.seat(a.owner.key())?;
        a.battle.finish(1 - loser, &mut a.first, &mut a.second);
        Ok(())
    }
    pub fn quit_battle(ctx: Context<Play>) -> Result<()> {
        let b = &mut ctx.accounts.battle;
        let loser = b.seat(ctx.accounts.owner.key())?;
        b.finish(1 - loser, &mut ctx.accounts.first, &mut ctx.accounts.second);
        Ok(())
    }

    // Gasless online battles (see arena.rs). The host opens a room with a browser key.
    pub fn open_room(ctx: Context<OpenRoom>, name: String, session: Pubkey) -> Result<()> {
        valid(&name)?;
        let a = ctx.accounts;
        a.battle.name = name;
        a.battle.players[0] = a.owner.key();
        a.player.battle = a.battle.key();
        a.seats.battle = a.battle.key();
        a.seats.sessions[0] = session;
        Ok(())
    }
    pub fn close_room(ctx: Context<CloseRoom>) -> Result<()> {
        ctx.accounts.player.battle = FREE;
        Ok(())
    }
    // The guest takes the second seat with their own browser key. The same transaction
    // then delegates the battle, both player records and the seats to the rollup.
    pub fn take_seat(ctx: Context<TakeSeat>, session: Pubkey) -> Result<()> {
        let a = ctx.accounts;
        a.battle.players[1] = a.owner.key();
        a.battle.status = STARTED;
        a.player.battle = a.battle.key();
        a.seats.sessions[1] = session;
        a.seats.moved_at = Clock::get()?.unix_timestamp;
        Ok(())
    }
    pub fn delegate_seat(ctx: Context<DelegateSeat>, kind: u8) -> Result<()> {
        let a = ctx.accounts;
        require_keys_eq!(*a.battle.owner, crate::ID, GameError::Unavailable);
        let battle = Battle::try_deserialize(&mut &a.battle.try_borrow_data()?[..])?;
        require!(battle.status == STARTED, GameError::Unavailable);
        battle.seat(a.owner.key())?;
        let key = a.battle.key();
        let seeds: &[&[u8]] = match kind {
            0 => &[b"battle", battle.name.as_bytes()],
            1 => &[b"player", battle.players[0].as_ref()],
            2 => &[b"player", battle.players[1].as_ref()],
            3 => &[b"seats", key.as_ref()],
            _ => return err!(GameError::Choice),
        };
        require_keys_eq!(
            a.target.key(),
            Pubkey::find_program_address(seeds, &crate::ID).0,
            GameError::Participant
        );
        a.delegate_target(
            &a.owner,
            seeds,
            ephemeral_rollups_sdk::cpi::DelegateConfig {
                validator: Some(pubkey!("MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e")),
                ..Default::default()
            },
        )?;
        Ok(())
    }
    // One move on the rollup: 1 attack, 2 defend, 0 forfeit, 3 claim the win from an
    // opponent who has not answered for IDLE_SECONDS. The deciding call settles on Solana.
    pub fn arena_turn(ctx: Context<ArenaTurn>, round: u32, choice: u8) -> Result<()> {
        let a = ctx.accounts;
        let i = a.seat()?;
        let now = Clock::get()?.unix_timestamp;
        if a.battle.status == STARTED {
            match choice {
                0 => a.battle.finish(1 - i, &mut a.first, &mut a.second),
                3 => {
                    require!(
                        a.battle.moves[i] != 0
                            && a.battle.moves[1 - i] == 0
                            && now - a.seats.moved_at >= IDLE_SECONDS,
                        GameError::Busy
                    );
                    a.battle.finish(i, &mut a.first, &mut a.second);
                }
                1 | 2 => {
                    require!(
                        a.battle.round == round && a.battle.moves[i] == 0,
                        GameError::Moved
                    );
                    let mana = if i == 0 { a.first.mana } else { a.second.mana };
                    require!(choice != 1 || mana >= 3, GameError::Mana);
                    a.battle.moves[i] = choice;
                    a.seats.moved_at = now;
                    if !a.battle.moves.contains(&0) {
                        a.battle.resolve(&mut a.first, &mut a.second);
                        if a.battle.status == STARTED {
                            a.first.roll()?;
                            a.second.roll()?;
                        }
                    }
                }
                _ => return err!(GameError::Choice),
            }
        }
        // Ended battles (including a retry after a stalled return) go back to Solana.
        if a.battle.status == ENDED {
            a.settle()?;
        }
        Ok(())
    }
}

fn pay<'info>(program: Pubkey, from: &AccountInfo<'info>, to: AccountInfo<'info>, amount: u64) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    anchor_lang::system_program::transfer(
        CpiContext::new(
            program,
            anchor_lang::system_program::Transfer {
                from: from.clone(),
                to,
            },
        ),
        amount,
    )
}

fn valid(name: &str) -> Result<()> {
    require!(
        !name.is_empty() && name.len() <= 32 && name.bytes().all(|c| c.is_ascii_alphanumeric()),
        GameError::Name
    );
    Ok(())
}

#[account]
#[derive(InitSpace)]
pub struct Player {
    pub owner: Pubkey,
    pub battle: Pubkey,
    pub mint: Pubkey,
    pub count: u32,
    pub health: u8,
    pub mana: u32,
    pub attack: u8,
    pub kind: u8,
    #[max_len(32)]
    pub name: String,
    #[max_len(32)]
    pub card_name: String,
}
impl Player {
    fn reset(&mut self) {
        self.health = 25;
        self.mana = 10;
        self.battle = FREE;
    }
    // Predictable like the original timestamp roll. Not suitable for prizes.
    fn roll(&mut self) -> Result<()> {
        let bytes =
            solana_sha256_hasher::hashv(&[self.mint.as_ref(), &Clock::get()?.slot.to_le_bytes()])
                .to_bytes();
        self.attack = match bytes[0] % 10 {
            0 => 5,
            n => n,
        };
        if self.kind == 0 {
            self.kind = 1 + bytes[1] % 5;
        }
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct Battle {
    pub players: [Pubkey; 2],
    pub winner: Pubkey,
    pub status: u8,
    pub moves: [u8; 2],
    pub round: u32,
    #[max_len(32)]
    pub name: String,
}
impl Battle {
    fn seat(&self, who: Pubkey) -> Result<usize> {
        self.players
            .iter()
            .position(|p| *p == who)
            .ok_or_else(|| error!(GameError::Participant))
    }
    fn resolve(&mut self, a: &mut Player, b: &mut Player) {
        let [x, y] = self.moves;
        let damage = |attacker: &Player, defender: &Player, m: u8, n: u8| {
            if m == 2 {
                0
            } else {
                attacker
                    .attack
                    .saturating_sub(if n == 2 { 10 - defender.attack } else { 0 })
            }
        };
        let da = damage(b, a, y, x);
        let db = damage(a, b, x, y);
        self.round += 1;
        self.moves = [0; 2];
        // Preserve the Solidity host-first tiebreak on simultaneous lethal attacks.
        if db >= b.health {
            self.finish(0, a, b);
        } else if da >= a.health {
            self.finish(1, a, b);
        } else {
            for (p, d, m) in [(a, da, x), (b, db, y)] {
                p.health -= d;
                p.mana = if m == 1 {
                    p.mana - 3
                } else {
                    p.mana.saturating_add(3)
                };
            }
        }
    }
    fn finish(&mut self, winner: usize, a: &mut Player, b: &mut Player) {
        self.winner = self.players[winner];
        self.status = ENDED;
        self.moves = [0; 2];
        a.reset();
        b.reset();
    }
}

#[derive(Accounts)]
#[instruction(index:u32)]
pub struct MintCard<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(init_if_needed,payer=owner,space=8+Player::INIT_SPACE,seeds=[b"player",owner.key().as_ref()],bump)]
    pub player: Box<Account<'info, Player>>,
    #[account(init,payer=owner,seeds=[b"card",owner.key().as_ref(),&index.to_le_bytes()],bump,mint::decimals=0,mint::authority=owner)]
    pub mint: Box<Account<'info, Mint>>,
    #[account(init,payer=owner,associated_token::mint=mint,associated_token::authority=owner)]
    pub ata: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(name:String)]
pub struct CreateBattle<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,constraint=player.battle==FREE @ GameError::Busy)]
    pub player: Account<'info, Player>,
    #[account(init,payer=owner,space=8+Battle::INIT_SPACE,seeds=[b"battle",name.as_bytes()],bump)]
    pub battle: Account<'info, Battle>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CancelBattle<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,has_one=battle)]
    pub player: Account<'info, Player>,
    #[account(mut,close=owner,constraint=battle.status==PENDING && battle.players[0]==owner.key())]
    pub battle: Account<'info, Battle>,
}

#[derive(Accounts)]
pub struct JoinBattle<'info> {
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,constraint=player.battle==FREE @ GameError::Busy)]
    pub player: Account<'info, Player>,
    #[account(mut,constraint=battle.status==PENDING && battle.players[0]!=owner.key() @ GameError::Unavailable)]
    pub battle: Account<'info, Battle>,
}

#[derive(Accounts)]
pub struct Play<'info> {
    pub owner: Signer<'info>,
    #[account(mut,constraint=battle.status==STARTED @ GameError::Unavailable)]
    pub battle: Account<'info, Battle>,
    #[account(mut,has_one=battle,constraint=first.owner==battle.players[0])]
    pub first: Account<'info, Player>,
    #[account(mut,has_one=battle,constraint=second.owner==battle.players[1])]
    pub second: Account<'info, Player>,
}

#[error_code]
pub enum GameError {
    #[msg("Use 1 to 32 letters or digits")]
    Name,
    #[msg("Player busy or card already minted")]
    Busy,
    #[msg("Battle unavailable")]
    Unavailable,
    #[msg("Not a participant")]
    Participant,
    #[msg("Move already submitted or round changed")]
    Moved,
    #[msg("Choose attack or defense")]
    Choice,
    #[msg("Attack requires three mana")]
    Mana,
    #[msg("Invalid or changed listing")]
    Listing,
    #[msg("Equip a revealed, unlisted card you own")]
    Equip,
}

#[ephemeral_rollups_sdk::anchor::vrf]
#[derive(Accounts)]
pub struct ClaimRelic<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner,seeds=[b"duel",owner.key().as_ref()],bump,constraint=solo.status==2 @ GameError::Unavailable)]
    pub solo: Account<'info, Solo>,
    #[account(init,payer=owner,space=8+Relic::INIT_SPACE,seeds=[b"relic",solo.key().as_ref(),&solo.nonce.to_le_bytes()],bump)]
    pub relic: Account<'info, Relic>,
    /// CHECK: only the MagicBlock base-layer queue.
    #[account(mut,address=ephemeral_rollups_sdk::vrf::consts::DEFAULT_QUEUE)]
    pub oracle_queue: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}
