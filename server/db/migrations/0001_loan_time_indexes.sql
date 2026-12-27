CREATE INDEX "loan_loaned_at_idx" ON "loan" USING btree ("loaned_at");--> statement-breakpoint
CREATE INDEX "loan_returned_at_idx" ON "loan" USING btree ("returned_at");