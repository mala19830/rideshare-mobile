-- Bllokimi i udhëtimit serializon pranimet, edhe kur ID-të e kërkesave ndryshojnë.
CREATE OR REPLACE FUNCTION prano_kerkesen(p_ride TEXT, p_request BIGINT, p_driver TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_seats INTEGER;
  v_status TEXT;
  v_rows INTEGER;
BEGIN
  SELECT u.vende INTO v_seats FROM udhetimet u
  JOIN profilet p ON p.github_id = u.shofer_id
  WHERE u.id = p_ride AND u.shofer_id = p_driver AND p.roli = 'shofer'
  FOR UPDATE OF u FOR SHARE OF p;
  IF NOT FOUND THEN RETURN 'forbidden'; END IF;

  SELECT status INTO v_status FROM kerkesat
  WHERE id = p_request AND ride_id = p_ride FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  IF v_status = 'accepted' THEN RETURN 'accepted'; END IF;
  IF v_status <> 'pending' THEN RETURN 'conflict'; END IF;
  IF v_seats <= 0 THEN RETURN 'full'; END IF;

  UPDATE kerkesat SET status = 'accepted'
  WHERE id = p_request AND ride_id = p_ride AND status = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN RAISE EXCEPTION 'Pranimi duhet të ndryshojë një kërkesë.'; END IF;

  UPDATE udhetimet SET vende = vende - 1
  WHERE id = p_ride AND shofer_id = p_driver AND vende > 0;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN RAISE EXCEPTION 'Pranimi duhet të ulë vendet e një udhëtimi.'; END IF;

  INSERT INTO njoftimet (request_id, recipient_id, type)
  SELECT id, passenger_id, 'accepted' FROM kerkesat WHERE id = p_request
  ON CONFLICT (request_id, type) DO NOTHING;
  RETURN 'accepted';
END;
$$;
