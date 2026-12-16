type BonusCard = {
  name: string
  metal: string
  condition: string
  cashback: string
}

export const bonusCards: readonly BonusCard[] = [
  {
    name: 'Серебряная карта', metal: '#d1d2d2',
    condition: 'Выдаётся при первом посещении', cashback: '2%',
  },
  {
    name: 'Золотая карта', metal: '#d3caba',
    condition: 'При сумме покупок от 250 000 ₽', cashback: '2,5%',
  },
  {
    name: 'Платиновая карта', metal: '#b6a9cc',
    condition: 'При сумме покупок от 350 000 ₽', cashback: '3%',
  },
]
