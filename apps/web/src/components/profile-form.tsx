"use client";

import { Button } from "@content-os/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@content-os/ui/components/field";
import { Input } from "@content-os/ui/components/input";
import { Textarea } from "@content-os/ui/components/textarea";

interface Profile {
  niche: string;
  voice: string;
}

export const ProfileForm = ({
  isPending,
  onSubmit,
  profile,
  submitLabel,
}: {
  isPending: boolean;
  onSubmit: (profile: Profile) => void;
  profile?: Profile;
  submitLabel: string;
}) => (
  <form
    onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSubmit({
        niche: String(data.get("niche")),
        voice: String(data.get("voice")),
      });
    }}
  >
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="niche">What do you post about?</FieldLabel>
        <Input
          defaultValue={profile?.niche}
          id="niche"
          maxLength={300}
          minLength={3}
          name="niche"
          placeholder="Building a small SaaS in public"
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="voice">How do you want to sound?</FieldLabel>
        <Textarea
          aria-describedby="voice-help"
          defaultValue={profile?.voice}
          id="voice"
          maxLength={500}
          minLength={3}
          name="voice"
          placeholder="Plain and direct. Short sentences. A bit dry."
          required
        />
        <FieldDescription id="voice-help">
          Your bots read both of these before they write anything.
        </FieldDescription>
      </Field>
      <Button className="self-start" disabled={isPending} type="submit">
        {isPending ? "Saving…" : submitLabel}
      </Button>
    </FieldGroup>
  </form>
);
