import { SpecialistsPage } from '../../features/specialists/site'
import { SpecialistReviewList } from '../../features/reviews'

export function SpecialistsSitePage() {
  return (
    <SpecialistReviewList>
      {reviews => <SpecialistsPage reviews={reviews} />}
    </SpecialistReviewList>
  )
}
