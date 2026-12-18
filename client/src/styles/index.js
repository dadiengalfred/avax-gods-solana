const styles = {
  // general
  headText: 'font-display font-bold uppercase text-ink sm:text-7xl text-5xl leading-none',
  normalText: 'font-body text-xl text-ink-2',
  footerText: 'font-body font-medium text-base text-ink',
  infoText: 'font-body font-medium text-lg text-ember-deep cursor-pointer',

  // glassmorphism
  glassEffect: 'bg-plate border-[3px] border-ink',

  // hoc page
  hocContainer: 'min-h-screen relative overflow-hidden bg-siteblack',
  hocContentBox: 'relative z-10 min-h-screen flex flex-col sm:px-12 px-6 py-6',
  hocLogo: 'w-[150px] h-[48px] object-contain cursor-pointer',
  hocBodyWrapper: 'flex-1 flex flex-col justify-center my-10',

  // join battle page
  joinHeadText: 'font-display font-bold uppercase text-2xl text-ink mb-3',
  joinContainer: 'flex flex-col gap-3 mt-3 mb-5',
  joinBattleTitle: 'font-body text-lg text-ink',
  joinLoading: 'font-body text-lg text-ink-2',

  // battleground page
  battlegroundContainer: 'relative min-h-screen bg-ash cast-grain flex-col py-12 px-4 text-ink',
  battleGroundsWrapper: 'flex-wrap mt-10 max-w-[1200px]',
  battleGroundCard: 'sm:w-[420px] w-full h-[260px] m-4 cursor-pointer border-[3px] border-ink shadow-cast bg-ink',
  battleGroundCardImg: 'w-full h-full object-cover',
  battleGroundCardText: 'font-display font-bold uppercase text-2xl text-plate-ink',

  // Game page
  gameContainer: 'w-screen min-h-screen bg-cover bg-no-repeat bg-center flex-col',
  gameMoveBox: 'sm:w-20 w-14 sm:h-20 h-14 cursor-pointer bg-plate text-ink border-[3px] border-ink shadow-cast-sm active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[translate,box-shadow,background-color] duration-100',
  gameMoveIcon: 'w-1/2 h-1/w-1/2 object-contain',

  // player info component
  playerImg: 'w-14 h-14 object-contain rounded-full',
  playerHealth: 'flex flex-row items-center bg-ink/85 border-[3px] border-ink p-2 sm:min-w-[512px] min-w-[312px] sm:min-h-[48px] min-h-[40px] mx-3',
  playerHealthBar: 'sm:w-4 w-2 sm:h-7 h-5',
  playerMana: 'w-14 h-14 bg-ink text-plate-ink figure font-semibold text-2xl border-[3px] border-ink cursor-default',
  playerInfo: 'font-body font-medium',
  playerInfoSpan: 'font-semibold',

  // card component
  cardContainer: 'relative sm:w-[260px] w-[220px] sm:h-[335px] h-[280px] z-0 transition-all',
  cardImg: 'w-full h-full object-contain',
  cardPointContainer: 'absolute sm:w-[40px] w-[32px] sm:h-[40px] h-[32px] rounded-[25px] bottom-[31.4%]',
  cardPoint: 'font-rajdhani text-[20px] font-bold',
  cardTextContainer: 'absolute w-full bottom-[13.5%] left-3',
  cardText: 'font-rajdhani text-[26px] font-bold text-white',

  // custom button component
  btn: 'btn-primary w-fit',

  // custom input component
  label: 'font-body font-medium text-base text-ink mb-2',
  input: 'bg-ash-2 text-ink placeholder:text-ink-muted border-2 border-ink shadow-well p-3 sm:max-w-[60%] max-w-full focus-visible:outline-ember-focus',

  // gameload component
  gameLoadContainer: 'absolute inset-0 z-10 w-full h-screen gameload flex-col',
  gameLoadBtnBox: 'w-full flex justify-end px-8',
  gameLoadText: 'font-body text-ink-2 text-xl mt-5 text-center',
  gameLoadPlayersBox: 'flex justify-evenly items-center mt-20',
  gameLoadPlayerImg: 'md:w-36 w-24 md:h-36 h-24 object-cover border-[3px] border-ink shadow-cast',
  gameLoadPlayerText: 'mt-3 font-display font-bold uppercase text-ink md:text-xl text-base',
  gameLoadVS: 'font-display font-bold uppercase text-ember-deep text-7xl mx-16',

  // gameInfo component
  gameInfoIconBox: 'absolute right-2 top-1/2',
  gameInfoIcon: 'bg-plate text-ink border-[3px] border-ink shadow-cast-sm w-11 h-11 cursor-pointer',
  gameInfoIconImg: 'w-3/5 h-3/5 object-contain invert',
  gameInfoSidebar: 'absolute z-20 p-8 right-0 top-0 h-screen w-[420px] max-w-full bg-ash cast-grain border-l-[3px] border-ink flex-col transition-transform ease-out duration-200',
  gameInfoSidebarCloseBox: 'flex justify-end mb-8',
  gameInfoSidebarClose: 'btn-secondary !px-3 !py-1 cursor-pointer',
  gameInfoHeading: 'font-display font-bold uppercase text-ink text-4xl',
  gameInfoText: 'font-body text-ink-2 text-base mb-3 pb-3 border-b border-ash-3',

  // common
  flexCenter: 'flex items-center justify-center',
  flexEnd: 'flex justify-end items-end',
  flexBetween: 'flex justify-between items-center',

  // alert
  info: 'text-ink bg-plate',
  success: 'text-ink bg-plate',
  failure: 'text-ember-focus bg-plate',
  alertContainer: 'fixed z-30 top-5 left-0 right-0 px-4',
  alertWrapper: 'flex items-center gap-2 px-4 py-3 border-[3px] border-ink shadow-cast-sm font-body font-medium text-base max-w-[640px] ',
  alertIcon: 'flex-shrink-0 inline w-6 h-6 mr-2',

  // modal
  modalText: 'font-display font-bold uppercase text-3xl text-ink mb-6 text-center',
};

export default styles;
