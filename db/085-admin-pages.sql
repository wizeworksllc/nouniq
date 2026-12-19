-- The last thing that each person did, for the list of who can do what.
CREATE INDEX person_activity ON kernel.events(tenant,actor,seq DESC);
