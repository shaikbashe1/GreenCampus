import { LockKeyhole } from 'lucide-react'
import { PhotoInput } from '../ui/index.js'

export const ID_CARD_PROMISE = 'Your ID card is used only to verify your account.'

// ID card for everyone, plus a profile photo for faculty. `keep` means one is already stored, so both are optional.
export function ApplicantPhotos({ role, photo, idCard, onPhoto, onIdCard, errors = {}, keep = false }) {
  const student = role === 'student'
  return (
    <div className="flex flex-col gap-6">
      {student ? null : (
        <div data-invalid={errors.photo ? true : undefined}>
          <PhotoInput
            label={keep ? 'New profile photo (optional)' : 'Profile photo'}
            hint={keep ? 'Leave this empty to keep the photo you already sent.' : 'A clear photo of your face.'}
            camera="user"
            value={photo}
            onChange={onPhoto}
            error={errors.photo}
            previewClass="aspect-square max-w-60"
          />
        </div>
      )}
      <div data-invalid={errors.idCard ? true : undefined} className="flex flex-col gap-3">
        <PhotoInput
          label={`${keep ? 'New photo of your ' : 'Photo of your '}${student ? 'college' : 'faculty'} ID card${keep ? ' (optional)' : ''}`}
          hint={
            keep
              ? 'Leave this empty to keep the card you already sent.'
              : 'Lay the card flat, fill the frame, and check that your name and number are easy to read.'
          }
          value={idCard}
          onChange={onIdCard}
          error={errors.idCard}
          previewClass="aspect-8/5"
        />
        <p className="flex items-start gap-2 text-base">
          <LockKeyhole size={20} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
          {ID_CARD_PROMISE}
        </p>
      </div>
    </div>
  )
}
