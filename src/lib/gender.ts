/**
 * The gender a person may give on their account (Settings › Account). It is
 * optional and private: never shown to other people, never sent to Notes.
 * Not set (null) means they'd rather not say.
 */
export const GENDERS = ["female", "male", "non_binary"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  female: "Female",
  male: "Male",
  non_binary: "Non-binary",
};

export function isGender(value: unknown): value is Gender {
  return (GENDERS as readonly unknown[]).includes(value);
}
