import type { SpecialistProfile } from '../../features/specialists'
import { SpecialistDetail } from '../../features/specialists/site'
import { SpecialistReviews } from '../../features/reviews'

export function SpecialistPage({ profile }: { profile: SpecialistProfile & { id: string } }) {
  return <SpecialistDetail profile={profile} reviews={<SpecialistReviews id={profile.id} />} />
}
