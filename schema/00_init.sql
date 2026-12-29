-- Talent Scout schema (source of truth for local/dev bootstrap).
-- Do NOT apply this file to a production database from automation.
-- Review with Alec before any hosted migration.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Profiles extend Supabase auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL PRIMARY KEY,
  email TEXT,
  username TEXT UNIQUE,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT username_length CHECK (
    username IS NULL OR (char_length(username) >= 3 AND char_length(username) <= 30)
  ),
  CONSTRAINT valid_email CHECK (
    email IS NULL OR email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
  )
);

CREATE TABLE IF NOT EXISTS public.saved_games (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  is_auto_save BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  game_data JSONB NOT NULL,
  CONSTRAINT saved_games_name_length CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT saved_games_version_length CHECK (char_length(version) BETWEEN 1 AND 32)
);

CREATE UNIQUE INDEX IF NOT EXISTS saved_games_one_autosave_per_user
  ON public.saved_games (user_id)
  WHERE is_auto_save;

CREATE INDEX IF NOT EXISTS saved_games_user_updated_idx
  ON public.saved_games (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  settings JSONB DEFAULT '{}' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT unique_user_settings UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS public.player_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  region_id TEXT NOT NULL,
  position TEXT NOT NULL,
  age_range JSONB NOT NULL,
  attribute_ranges JSONB NOT NULL,
  potential_ranges JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.generated_players (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  template_id UUID REFERENCES public.player_templates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  region_id TEXT NOT NULL,
  age INTEGER NOT NULL,
  position TEXT NOT NULL,
  attributes JSONB NOT NULL,
  potential INTEGER NOT NULL,
  scouting_report JSONB NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  CONSTRAINT generated_players_age CHECK (age BETWEEN 16 AND 35),
  CONSTRAINT generated_players_potential CHECK (potential BETWEEN 1 AND 10)
);

CREATE INDEX IF NOT EXISTS generated_players_user_region_idx
  ON public.generated_players (user_id, region_id, generated_at DESC);

CREATE INDEX IF NOT EXISTS generated_players_user_position_idx
  ON public.generated_players (user_id, position, generated_at DESC);

CREATE TABLE IF NOT EXISTS public.scout_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nationality TEXT NOT NULL,
  skill_ranges JSONB NOT NULL,
  salary_range JSONB NOT NULL, -- placeholder example: {"min": 1000, "max": 5000}
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.generated_scouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  template_id UUID REFERENCES public.scout_templates(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  nationality TEXT NOT NULL,
  skills JSONB NOT NULL,
  salary INTEGER NOT NULL,
  description TEXT NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS generated_scouts_user_generated_idx
  ON public.generated_scouts (user_id, generated_at DESC);

CREATE TABLE IF NOT EXISTS public.match_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  region_id TEXT NOT NULL,
  team_level_range JSONB NOT NULL,
  talent_probability_range JSONB NOT NULL, -- placeholder example: {"min": 0.1, "max": 0.5}
  action_point_cost_range JSONB NOT NULL, -- placeholder example: {"min": 1, "max": 3}
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.generated_matches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  template_id UUID REFERENCES public.match_templates(id) ON DELETE SET NULL,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  location TEXT NOT NULL,
  region_id TEXT NOT NULL,
  date INTEGER NOT NULL,
  talent_probability FLOAT NOT NULL,
  action_point_cost INTEGER NOT NULL,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS generated_matches_user_region_idx
  ON public.generated_matches (user_id, region_id, generated_at DESC);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scout_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_scouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are viewable by owner"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Saved games are viewable by owner"
  ON public.saved_games FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own saved games"
  ON public.saved_games FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own saved games"
  ON public.saved_games FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own saved games"
  ON public.saved_games FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "User settings are viewable by owner"
  ON public.user_settings FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own settings"
  ON public.user_settings FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own settings"
  ON public.user_settings FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Player templates are viewable by authenticated users"
  ON public.player_templates FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Generated players are viewable by owner"
  ON public.generated_players FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own generated players"
  ON public.generated_players FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Scout templates are viewable by authenticated users"
  ON public.scout_templates FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Generated scouts are viewable by owner"
  ON public.generated_scouts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own generated scouts"
  ON public.generated_scouts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Match templates are viewable by authenticated users"
  ON public.match_templates FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Generated matches are viewable by owner"
  ON public.generated_matches FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own generated matches"
  ON public.generated_matches FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_saved_games_updated_at
BEFORE UPDATE ON public.saved_games
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_user_settings_updated_at
BEFORE UPDATE ON public.user_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_player_templates_updated_at
BEFORE UPDATE ON public.player_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_scout_templates_updated_at
BEFORE UPDATE ON public.scout_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_match_templates_updated_at
BEFORE UPDATE ON public.match_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_username TEXT;
BEGIN
  requested_username := NEW.raw_user_meta_data->>'username';
  IF requested_username IS NOT NULL AND (
    char_length(requested_username) < 3 OR char_length(requested_username) > 30
  ) THEN
    requested_username := NULL;
  END IF;

  INSERT INTO public.profiles (id, email, username, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    requested_username,
    NEW.raw_user_meta_data->>'display_name'
  );

  INSERT INTO public.user_settings (user_id, settings)
  VALUES (NEW.id, '{"theme": "light", "notifications": true, "sound": true}'::jsonb);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_games TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;
GRANT SELECT ON public.player_templates TO authenticated;
GRANT SELECT, INSERT ON public.generated_players TO authenticated;
GRANT SELECT ON public.scout_templates TO authenticated;
GRANT SELECT, INSERT ON public.generated_scouts TO authenticated;
GRANT SELECT ON public.match_templates TO authenticated;
GRANT SELECT, INSERT ON public.generated_matches TO authenticated;
